-- Create comprehensive notification system for QCC CHEMSTORE APP
-- This handles real-time alerts, email notifications, and user preferences

-- Create notification_types table
CREATE TABLE IF NOT EXISTS notification_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- system, chemical, user, security
    default_enabled BOOLEAN DEFAULT true,
    can_disable BOOLEAN DEFAULT true,
    severity VARCHAR(20) DEFAULT 'INFO', -- INFO, WARNING, ERROR, CRITICAL
    template_subject TEXT,
    template_body TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default notification types
INSERT INTO notification_types (name, description, category, severity, template_subject, template_body) VALUES
('chemical_expiring_soon', 'Chemical expiring within 30 days', 'chemical', 'WARNING', 
 'Chemical Expiring Soon: {{chemical_name}}', 
 'The chemical {{chemical_name}} (Batch: {{batch_number}}) will expire on {{expiry_date}}. Please take appropriate action.'),
('chemical_expired', 'Chemical has expired', 'chemical', 'ERROR',
 'Chemical Expired: {{chemical_name}}',
 'The chemical {{chemical_name}} (Batch: {{batch_number}}) expired on {{expiry_date}}. Please remove from inventory immediately.'),
('low_stock_alert', 'Chemical stock below minimum level', 'chemical', 'WARNING',
 'Low Stock Alert: {{chemical_name}}',
 'The stock level for {{chemical_name}} at {{location_name}} is {{current_stock}} {{unit}}, which is below the minimum level of {{minimum_stock}} {{unit}}.'),
('out_of_stock', 'Chemical is out of stock', 'chemical', 'ERROR',
 'Out of Stock: {{chemical_name}}',
 'The chemical {{chemical_name}} at {{location_name}} is completely out of stock. Please reorder immediately.'),
('new_chemical_receipt', 'New chemical received', 'chemical', 'INFO',
 'New Chemical Receipt: {{chemical_name}}',
 'New batch of {{chemical_name}} received from {{supplier_name}}. Batch: {{batch_number}}, Quantity: {{quantity}} {{unit}}.'),
('issuance_request', 'Chemical issuance request', 'chemical', 'INFO',
 'Issuance Request: {{chemical_name}}',
 'New issuance request for {{chemical_name}} from {{requester_name}}. REQ No: {{requisition_number}}.'),
('user_login_failed', 'Failed login attempt', 'security', 'WARNING',
 'Failed Login Attempt',
 'Failed login attempt detected for user {{email}} from IP {{ip_address}} at {{timestamp}}.'),
('user_account_locked', 'User account locked', 'security', 'ERROR',
 'Account Locked: {{user_name}}',
 'User account for {{user_name}} ({{email}}) has been locked due to multiple failed login attempts.'),
('system_maintenance', 'System maintenance notification', 'system', 'INFO',
 'System Maintenance Scheduled',
 'System maintenance is scheduled for {{maintenance_date}}. Expected downtime: {{duration}}.'),
('backup_completed', 'System backup completed', 'system', 'INFO',
 'Backup Completed Successfully',
 'System backup completed successfully at {{backup_time}}. Backup size: {{backup_size}}.'),
('backup_failed', 'System backup failed', 'system', 'ERROR',
 'Backup Failed',
 'System backup failed at {{backup_time}}. Error: {{error_message}}. Please check system logs.')
ON CONFLICT (name) DO NOTHING;

-- Create notifications table
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_type_id UUID REFERENCES notification_types(id),
    recipient_id UUID REFERENCES qcc_users(id),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    data JSONB, -- Additional data for the notification
    severity VARCHAR(20) DEFAULT 'INFO',
    read_at TIMESTAMP WITH TIME ZONE,
    dismissed_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Indexes for performance
    INDEX idx_notifications_recipient_id (recipient_id),
    INDEX idx_notifications_created_at (created_at),
    INDEX idx_notifications_read_at (read_at),
    INDEX idx_notifications_severity (severity),
    INDEX idx_notifications_type (notification_type_id)
);

-- Create user_notification_preferences table
CREATE TABLE IF NOT EXISTS user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES qcc_users(id),
    notification_type_id UUID REFERENCES notification_types(id),
    in_app_enabled BOOLEAN DEFAULT true,
    email_enabled BOOLEAN DEFAULT true,
    sms_enabled BOOLEAN DEFAULT false,
    push_enabled BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(user_id, notification_type_id)
);

-- Create notification_delivery_log table
CREATE TABLE IF NOT EXISTS notification_delivery_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID REFERENCES notifications(id),
    delivery_method VARCHAR(20) NOT NULL, -- in_app, email, sms, push
    status VARCHAR(20) NOT NULL, -- pending, sent, delivered, failed
    error_message TEXT,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    INDEX idx_delivery_log_notification_id (notification_id),
    INDEX idx_delivery_log_status (status),
    INDEX idx_delivery_log_method (delivery_method)
);

-- Create function to send notification
CREATE OR REPLACE FUNCTION send_notification(
    p_notification_type VARCHAR(100),
    p_recipient_id UUID,
    p_title VARCHAR(255),
    p_message TEXT,
    p_data JSONB DEFAULT NULL,
    p_expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    notification_id UUID;
    type_record RECORD;
    pref_record RECORD;
BEGIN
    -- Get notification type
    SELECT * INTO type_record 
    FROM notification_types 
    WHERE name = p_notification_type;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Notification type % not found', p_notification_type;
    END IF;
    
    -- Create notification
    INSERT INTO notifications (
        notification_type_id,
        recipient_id,
        title,
        message,
        data,
        severity,
        expires_at
    ) VALUES (
        type_record.id,
        p_recipient_id,
        p_title,
        p_message,
        p_data,
        type_record.severity,
        COALESCE(p_expires_at, NOW() + INTERVAL '30 days')
    ) RETURNING id INTO notification_id;
    
    -- Get user preferences
    SELECT * INTO pref_record
    FROM user_notification_preferences
    WHERE user_id = p_recipient_id 
    AND notification_type_id = type_record.id;
    
    -- If no preferences exist, use defaults
    IF NOT FOUND THEN
        INSERT INTO user_notification_preferences (
            user_id,
            notification_type_id,
            in_app_enabled,
            email_enabled,
            sms_enabled,
            push_enabled
        ) VALUES (
            p_recipient_id,
            type_record.id,
            type_record.default_enabled,
            type_record.default_enabled,
            false,
            type_record.default_enabled
        );
        
        -- Set default preferences for delivery
        pref_record.in_app_enabled := type_record.default_enabled;
        pref_record.email_enabled := type_record.default_enabled;
        pref_record.sms_enabled := false;
        pref_record.push_enabled := type_record.default_enabled;
    END IF;
    
    -- Log delivery attempts
    IF pref_record.in_app_enabled THEN
        INSERT INTO notification_delivery_log (notification_id, delivery_method, status)
        VALUES (notification_id, 'in_app', 'delivered');
    END IF;
    
    IF pref_record.email_enabled THEN
        INSERT INTO notification_delivery_log (notification_id, delivery_method, status)
        VALUES (notification_id, 'email', 'pending');
    END IF;
    
    IF pref_record.push_enabled THEN
        INSERT INTO notification_delivery_log (notification_id, delivery_method, status)
        VALUES (notification_id, 'push', 'pending');
    END IF;
    
    RETURN notification_id;
END;
$$ LANGUAGE plpgsql;

-- Create function to check for expiring chemicals and send notifications
CREATE OR REPLACE FUNCTION check_expiring_chemicals()
RETURNS INTEGER AS $$
DECLARE
    expiring_record RECORD;
    notification_count INTEGER := 0;
    warning_days INTEGER := 30;
    critical_days INTEGER := 7;
BEGIN
    -- Check for chemicals expiring within warning period
    FOR expiring_record IN
        SELECT 
            cr.id,
            cr.chemical_id,
            cr.batch_number,
            cr.expiry_date,
            cr.location_id,
            c.name as chemical_name,
            l.name as location_name,
            EXTRACT(days FROM cr.expiry_date - CURRENT_DATE) as days_until_expiry
        FROM chemical_receipts cr
        JOIN chemicals c ON cr.chemical_id = c.id
        JOIN qcc_locations l ON cr.location_id = l.id
        WHERE cr.expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
        AND cr.expiry_date > CURRENT_DATE
        AND NOT EXISTS (
            SELECT 1 FROM notifications n
            JOIN notification_types nt ON n.notification_type_id = nt.id
            WHERE nt.name = 'chemical_expiring_soon'
            AND n.data->>'batch_number' = cr.batch_number
            AND n.created_at > CURRENT_DATE - INTERVAL '1 day'
        )
    LOOP
        -- Send notification to location keepers and admin
        INSERT INTO notifications (
            notification_type_id,
            recipient_id,
            title,
            message,
            data,
            severity
        )
        SELECT 
            nt.id,
            u.id,
            format('Chemical Expiring Soon: %s', expiring_record.chemical_name),
            format('The chemical %s (Batch: %s) will expire on %s (%s days). Please take appropriate action.',
                expiring_record.chemical_name,
                expiring_record.batch_number,
                expiring_record.expiry_date::date,
                expiring_record.days_until_expiry::integer
            ),
            jsonb_build_object(
                'chemical_id', expiring_record.chemical_id,
                'chemical_name', expiring_record.chemical_name,
                'batch_number', expiring_record.batch_number,
                'expiry_date', expiring_record.expiry_date,
                'location_id', expiring_record.location_id,
                'location_name', expiring_record.location_name,
                'days_until_expiry', expiring_record.days_until_expiry
            ),
            CASE 
                WHEN expiring_record.days_until_expiry <= critical_days THEN 'ERROR'
                ELSE 'WARNING'
            END
        FROM notification_types nt
        CROSS JOIN qcc_users u
        JOIN user_roles ur ON u.role_id = ur.id
        WHERE nt.name = 'chemical_expiring_soon'
        AND (
            ur.name = 'Admin'
            OR (ur.name LIKE '%Keeper%' AND u.location_id = expiring_record.location_id)
        );
        
        notification_count := notification_count + 1;
    END LOOP;
    
    RETURN notification_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to check low stock and send notifications
CREATE OR REPLACE FUNCTION check_low_stock()
RETURNS INTEGER AS $$
DECLARE
    stock_record RECORD;
    notification_count INTEGER := 0;
BEGIN
    FOR stock_record IN
        SELECT 
            cs.chemical_id,
            cs.location_id,
            cs.current_stock,
            cs.minimum_stock,
            cs.measurement_unit,
            c.name as chemical_name,
            l.name as location_name
        FROM chemical_stock cs
        JOIN chemicals c ON cs.chemical_id = c.id
        JOIN qcc_locations l ON cs.location_id = l.id
        WHERE cs.current_stock <= cs.minimum_stock
        AND NOT EXISTS (
            SELECT 1 FROM notifications n
            JOIN notification_types nt ON n.notification_type_id = nt.id
            WHERE nt.name IN ('low_stock_alert', 'out_of_stock')
            AND n.data->>'chemical_id' = cs.chemical_id::text
            AND n.data->>'location_id' = cs.location_id::text
            AND n.created_at > CURRENT_DATE - INTERVAL '1 day'
        )
    LOOP
        -- Determine if out of stock or just low
        INSERT INTO notifications (
            notification_type_id,
            recipient_id,
            title,
            message,
            data,
            severity
        )
        SELECT 
            nt.id,
            u.id,
            format('%s: %s', 
                CASE WHEN stock_record.current_stock = 0 THEN 'Out of Stock' ELSE 'Low Stock Alert' END,
                stock_record.chemical_name
            ),
            format('The stock level for %s at %s is %s %s%s.',
                stock_record.chemical_name,
                stock_record.location_name,
                stock_record.current_stock,
                stock_record.measurement_unit,
                CASE WHEN stock_record.current_stock = 0 
                     THEN '. Please reorder immediately'
                     ELSE format(', which is below the minimum level of %s %s', 
                                stock_record.minimum_stock, stock_record.measurement_unit)
                END
            ),
            jsonb_build_object(
                'chemical_id', stock_record.chemical_id,
                'chemical_name', stock_record.chemical_name,
                'location_id', stock_record.location_id,
                'location_name', stock_record.location_name,
                'current_stock', stock_record.current_stock,
                'minimum_stock', stock_record.minimum_stock,
                'measurement_unit', stock_record.measurement_unit
            ),
            CASE WHEN stock_record.current_stock = 0 THEN 'ERROR' ELSE 'WARNING' END
        FROM notification_types nt
        CROSS JOIN qcc_users u
        JOIN user_roles ur ON u.role_id = ur.id
        WHERE nt.name = CASE WHEN stock_record.current_stock = 0 THEN 'out_of_stock' ELSE 'low_stock_alert' END
        AND (
            ur.name = 'Admin'
            OR (ur.name LIKE '%Keeper%' AND u.location_id = stock_record.location_id)
        );
        
        notification_count := notification_count + 1;
    END LOOP;
    
    RETURN notification_count;
END;
$$ LANGUAGE plpgsql;

-- Enable Row Level Security
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_delivery_log ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for notifications
CREATE POLICY notifications_select_policy ON notifications
    FOR SELECT
    USING (
        recipient_id = auth.uid()
        OR
        EXISTS (
            SELECT 1 FROM qcc_users u
            JOIN user_roles ur ON u.role_id = ur.id
            WHERE u.id = auth.uid()
            AND ur.name = 'Admin'
        )
    );

CREATE POLICY notifications_update_policy ON notifications
    FOR UPDATE
    USING (recipient_id = auth.uid())
    WITH CHECK (recipient_id = auth.uid());

-- Create policies for user preferences
CREATE POLICY user_preferences_policy ON user_notification_preferences
    FOR ALL
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

COMMENT ON TABLE notifications IS 'Store all system notifications for users';
COMMENT ON TABLE notification_types IS 'Define different types of notifications and their templates';
COMMENT ON TABLE user_notification_preferences IS 'User preferences for different notification types';
COMMENT ON TABLE notification_delivery_log IS 'Log of notification delivery attempts and status';
