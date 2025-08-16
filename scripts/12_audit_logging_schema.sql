-- Create comprehensive audit logging system for QCC CHEMSTORE APP
-- This tracks all user actions, data changes, and system events

-- Create audit_logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES qcc_users(id),
    action VARCHAR(50) NOT NULL, -- CREATE, READ, UPDATE, DELETE, LOGIN, LOGOUT, etc.
    table_name VARCHAR(100), -- Table affected (if applicable)
    record_id VARCHAR(100), -- ID of the record affected
    old_values JSONB, -- Previous values (for updates/deletes)
    new_values JSONB, -- New values (for creates/updates)
    ip_address INET,
    user_agent TEXT,
    session_id VARCHAR(255),
    module VARCHAR(50), -- chemicals, users, locations, etc.
    description TEXT, -- Human-readable description of the action
    metadata JSONB, -- Additional context data
    severity VARCHAR(20) DEFAULT 'INFO', -- INFO, WARNING, ERROR, CRITICAL
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Indexes for performance
    INDEX idx_audit_logs_user_id (user_id),
    INDEX idx_audit_logs_created_at (created_at),
    INDEX idx_audit_logs_action (action),
    INDEX idx_audit_logs_table_name (table_name),
    INDEX idx_audit_logs_module (module),
    INDEX idx_audit_logs_severity (severity)
);

-- Create audit_log_retention_policy table
CREATE TABLE IF NOT EXISTS audit_log_retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module VARCHAR(50) NOT NULL,
    action VARCHAR(50) NOT NULL,
    retention_days INTEGER NOT NULL DEFAULT 2555, -- 7 years default
    archive_after_days INTEGER DEFAULT 365, -- Archive after 1 year
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(module, action)
);

-- Insert default retention policies
INSERT INTO audit_log_retention_policies (module, action, retention_days, archive_after_days) VALUES
('chemicals', 'CREATE', 2555, 365),
('chemicals', 'UPDATE', 2555, 365),
('chemicals', 'DELETE', 2555, 365),
('chemical_issuances', 'CREATE', 2555, 365),
('chemical_issuances', 'UPDATE', 2555, 365),
('chemical_receipts', 'CREATE', 2555, 365),
('chemical_receipts', 'UPDATE', 2555, 365),
('users', 'CREATE', 2555, 365),
('users', 'UPDATE', 2555, 365),
('users', 'DELETE', 2555, 365),
('auth', 'LOGIN', 365, 90),
('auth', 'LOGOUT', 365, 90),
('auth', 'FAILED_LOGIN', 730, 180),
('system', 'BACKUP', 365, 90),
('system', 'RESTORE', 2555, 365)
ON CONFLICT (module, action) DO NOTHING;

-- Create function to automatically log database changes
CREATE OR REPLACE FUNCTION log_audit_trail()
RETURNS TRIGGER AS $$
DECLARE
    audit_user_id UUID;
    audit_action VARCHAR(50);
    old_data JSONB;
    new_data JSONB;
BEGIN
    -- Get current user ID from session (simplified - would need proper session management)
    audit_user_id := current_setting('app.current_user_id', true)::UUID;
    
    -- Determine action type
    IF TG_OP = 'INSERT' THEN
        audit_action := 'CREATE';
        old_data := NULL;
        new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        audit_action := 'UPDATE';
        old_data := to_jsonb(OLD);
        new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        audit_action := 'DELETE';
        old_data := to_jsonb(OLD);
        new_data := NULL;
    END IF;
    
    -- Insert audit log
    INSERT INTO audit_logs (
        user_id,
        action,
        table_name,
        record_id,
        old_values,
        new_values,
        module,
        description,
        severity
    ) VALUES (
        audit_user_id,
        audit_action,
        TG_TABLE_NAME,
        COALESCE(NEW.id::TEXT, OLD.id::TEXT),
        old_data,
        new_data,
        CASE 
            WHEN TG_TABLE_NAME LIKE 'chemical%' THEN 'chemicals'
            WHEN TG_TABLE_NAME LIKE 'qcc_users%' THEN 'users'
            WHEN TG_TABLE_NAME LIKE 'qcc_locations%' THEN 'locations'
            ELSE 'system'
        END,
        format('%s %s on %s', audit_action, TG_TABLE_NAME, COALESCE(NEW.id::TEXT, OLD.id::TEXT)),
        'INFO'
    );
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create triggers for audit logging on key tables
DROP TRIGGER IF EXISTS audit_chemicals ON chemicals;
CREATE TRIGGER audit_chemicals
    AFTER INSERT OR UPDATE OR DELETE ON chemicals
    FOR EACH ROW EXECUTE FUNCTION log_audit_trail();

DROP TRIGGER IF EXISTS audit_chemical_issuances ON chemical_issuances;
CREATE TRIGGER audit_chemical_issuances
    AFTER INSERT OR UPDATE OR DELETE ON chemical_issuances
    FOR EACH ROW EXECUTE FUNCTION log_audit_trail();

DROP TRIGGER IF EXISTS audit_chemical_receipts ON chemical_receipts;
CREATE TRIGGER audit_chemical_receipts
    AFTER INSERT OR UPDATE OR DELETE ON chemical_receipts
    FOR EACH ROW EXECUTE FUNCTION log_audit_trail();

DROP TRIGGER IF EXISTS audit_qcc_users ON qcc_users;
CREATE TRIGGER audit_qcc_users
    AFTER INSERT OR UPDATE OR DELETE ON qcc_users
    FOR EACH ROW EXECUTE FUNCTION log_audit_trail();

DROP TRIGGER IF EXISTS audit_qcc_locations ON qcc_locations;
CREATE TRIGGER audit_qcc_locations
    AFTER INSERT OR UPDATE OR DELETE ON qcc_locations
    FOR EACH ROW EXECUTE FUNCTION log_audit_trail();

-- Create function to clean up old audit logs based on retention policy
CREATE OR REPLACE FUNCTION cleanup_audit_logs()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER := 0;
    policy_record RECORD;
BEGIN
    -- Loop through retention policies and delete old logs
    FOR policy_record IN 
        SELECT module, action, retention_days 
        FROM audit_log_retention_policies 
    LOOP
        DELETE FROM audit_logs 
        WHERE module = policy_record.module 
        AND action = policy_record.action 
        AND created_at < NOW() - INTERVAL '1 day' * policy_record.retention_days;
        
        GET DIAGNOSTICS deleted_count = ROW_COUNT;
    END LOOP;
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to get audit trail for a specific record
CREATE OR REPLACE FUNCTION get_audit_trail(
    p_table_name VARCHAR(100),
    p_record_id VARCHAR(100)
)
RETURNS TABLE (
    id UUID,
    user_name TEXT,
    action VARCHAR(50),
    old_values JSONB,
    new_values JSONB,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        al.id,
        qu.full_name as user_name,
        al.action,
        al.old_values,
        al.new_values,
        al.description,
        al.created_at
    FROM audit_logs al
    LEFT JOIN qcc_users qu ON al.user_id = qu.id
    WHERE al.table_name = p_table_name
    AND al.record_id = p_record_id
    ORDER BY al.created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Enable Row Level Security on audit_logs
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for audit_logs
CREATE POLICY audit_logs_select_policy ON audit_logs
    FOR SELECT
    USING (
        -- Admin can see all logs
        EXISTS (
            SELECT 1 FROM qcc_users 
            WHERE id = auth.uid() 
            AND user_roles.name = 'Admin'
        )
        OR
        -- Users can see their own logs
        user_id = auth.uid()
        OR
        -- Keepers can see logs from their scope
        EXISTS (
            SELECT 1 FROM qcc_users u
            JOIN user_roles ur ON u.role_id = ur.id
            WHERE u.id = auth.uid()
            AND ur.name LIKE '%Keeper%'
            AND (
                -- Same location or hierarchical access
                user_id IN (
                    SELECT id FROM qcc_users 
                    WHERE location_id = u.location_id 
                    OR region_id = u.region_id
                )
            )
        )
    );

-- Create policy for inserting audit logs (system only)
CREATE POLICY audit_logs_insert_policy ON audit_logs
    FOR INSERT
    WITH CHECK (true); -- Allow system to insert audit logs

-- No update or delete policies - audit logs should be immutable
CREATE POLICY audit_logs_no_update ON audit_logs
    FOR UPDATE
    USING (false);

CREATE POLICY audit_logs_no_delete ON audit_logs
    FOR DELETE
    USING (false);

COMMENT ON TABLE audit_logs IS 'Comprehensive audit trail for all system activities';
COMMENT ON TABLE audit_log_retention_policies IS 'Data retention policies for different types of audit logs';
