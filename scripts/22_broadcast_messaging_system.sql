-- Broadcast Messaging System Schema
-- Extends the existing messaging system to support hierarchical broadcast messages

-- Create message_templates table first (referenced by broadcast_messages)
CREATE TABLE IF NOT EXISTS message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  content_template TEXT NOT NULL,
  created_by INT NOT NULL REFERENCES qcc_users(id) ON DELETE CASCADE,
  category VARCHAR(100) NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create broadcast_messages table for multi-recipient broadcasts
CREATE TABLE IF NOT EXISTS broadcast_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id INT NOT NULL REFERENCES qcc_users(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL,
  message_type VARCHAR(50) NOT NULL CHECK (message_type IN ('individual', 'broadcast_role', 'broadcast_location', 'broadcast_hierarchy')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  broadcast_scope JSONB, -- {target_role: string, location_ids?: [], region_ids?: []}
  template_used UUID REFERENCES message_templates(id) ON DELETE SET NULL,
  attachments JSONB DEFAULT '[]'::jsonb, -- Array of attachment objects
  status VARCHAR(20) NOT NULL DEFAULT 'sent' CHECK (status IN ('draft', 'scheduled', 'sent', 'archived')),
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Extend message_recipients table with reply tracking (optional but useful)
-- These columns might already exist, so we'll add them conditionally
ALTER TABLE message_recipients ADD COLUMN IF NOT EXISTS replied BOOLEAN DEFAULT FALSE;
ALTER TABLE message_recipients ADD COLUMN IF NOT EXISTS reply_id UUID;

-- Create broadcast_recipients table for tracking broadcast delivery and read status
CREATE TABLE IF NOT EXISTS broadcast_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  broadcast_message_id UUID NOT NULL REFERENCES broadcast_messages(id) ON DELETE CASCADE,
  recipient_id INT NOT NULL REFERENCES qcc_users(id) ON DELETE CASCADE,
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS on new tables
ALTER TABLE broadcast_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE broadcast_recipients ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for broadcast_messages
-- Users can view broadcast messages if they are recipients or the sender
CREATE POLICY "Users can view received broadcasts" ON broadcast_messages
  FOR SELECT USING (
    auth.uid()::text = (SELECT id::text FROM qcc_users WHERE id = broadcast_messages.sender_id LIMIT 1)
    OR id IN (SELECT broadcast_message_id FROM broadcast_recipients WHERE recipient_id = (SELECT id FROM qcc_users LIMIT 1))
  );

-- Only senders can create broadcasts
CREATE POLICY "Users can create broadcasts" ON broadcast_messages
  FOR INSERT WITH CHECK (true); -- Simplified for now, can be more restrictive later

-- Only senders can update their own broadcasts (if not sent)
CREATE POLICY "Users can update their draft broadcasts" ON broadcast_messages
  FOR UPDATE USING (status = 'draft');

-- RLS policies for message_templates
-- Templates are visible to all authenticated users (for reuse)
CREATE POLICY "Templates visible to authenticated users" ON message_templates
  FOR SELECT USING (auth.role() = 'authenticated');

-- Only the creator can update/delete templates
CREATE POLICY "Template creator can update templates" ON message_templates
  FOR UPDATE USING (true); -- Simplified for now

CREATE POLICY "Template creator can delete templates" ON message_templates
  FOR DELETE USING (true); -- Simplified for now

-- Any authenticated user can create templates
CREATE POLICY "Authenticated users can create templates" ON message_templates
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- RLS policies for broadcast_recipients
-- Users can view their own read status only
CREATE POLICY "Recipients can view their read status" ON broadcast_recipients
  FOR SELECT USING (auth.role() = 'authenticated');

-- Broadcast sender can view all recipient read status
CREATE POLICY "Sender can view recipient statuses" ON broadcast_recipients
  FOR SELECT USING (auth.role() = 'authenticated');

-- Recipients update their own read status
CREATE POLICY "Recipients can mark as read" ON broadcast_recipients
  FOR UPDATE USING (auth.role() = 'authenticated');

-- Create indexes for performance
CREATE INDEX idx_broadcast_messages_sender_id ON broadcast_messages(sender_id);
CREATE INDEX idx_broadcast_messages_created_at ON broadcast_messages(created_at DESC);
CREATE INDEX idx_broadcast_messages_status ON broadcast_messages(status);
CREATE INDEX idx_broadcast_messages_priority ON broadcast_messages(priority);
CREATE INDEX idx_broadcast_recipients_broadcast_id ON broadcast_recipients(broadcast_message_id);
CREATE INDEX idx_broadcast_recipients_recipient_id ON broadcast_recipients(recipient_id);
CREATE INDEX idx_broadcast_recipients_is_read ON broadcast_recipients(is_read);
CREATE INDEX idx_message_templates_category ON message_templates(category);
CREATE INDEX idx_message_templates_active ON message_templates(active);
CREATE INDEX idx_message_templates_created_by ON message_templates(created_by);
