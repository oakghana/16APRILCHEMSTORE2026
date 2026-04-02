"use client"

import { createClient } from "@/lib/supabase/client"

export interface AuditLogEntry {
  action: string
  tableName?: string
  recordId?: string
  oldValues?: any
  newValues?: any
  module: string
  description: string
  severity?: "INFO" | "WARNING" | "ERROR" | "CRITICAL"
  metadata?: any
}

export class AuditLogger {
  private static instance: AuditLogger
  private supabase = createClient()

  private constructor() {}

  public static getInstance(): AuditLogger {
    if (!AuditLogger.instance) {
      AuditLogger.instance = new AuditLogger()
    }
    return AuditLogger.instance
  }

  async log(entry: AuditLogEntry): Promise<void> {
    try {
      // Get current user session
      const {
        data: { user },
      } = await this.supabase.auth.getUser()

      // Get user details from qcc_users table
      let userId: number | null = null
      let userEmail: string | null = user?.email || null
      
      if (user?.email) {
        const { data: qccUser } = await this.supabase
          .from("qcc_users")
          .select("id")
          .eq("email", user.email)
          .single()
        userId = qccUser?.id || null
      }

      // Get client information
      const clientInfo = this.getClientInfo()

      // Build audit entry matching the actual audit_logs table schema
      // Columns: id, user_id, user_email, action, table_name, record_id, old_values, new_values, description, severity, ip_address, user_agent, session_id, created_at
      // record_id is bigint so we need to handle it carefully - only parse if numeric
      let recordIdParsed: number | null = null
      if (entry.recordId) {
        const parsed = parseInt(entry.recordId, 10)
        recordIdParsed = isNaN(parsed) ? null : parsed
      }

      const auditEntry = {
        user_id: userId,
        user_email: userEmail,
        action: entry.action,
        table_name: entry.tableName || null,
        record_id: recordIdParsed,
        old_values: entry.oldValues || null,
        new_values: entry.newValues || null,
        description: `[${entry.module || 'SYSTEM'}] ${entry.description}`,
        severity: entry.severity || "INFO",
        ip_address: null, // Server-side only
        user_agent: clientInfo.userAgent,
        session_id: clientInfo.sessionId,
      }

      const { error } = await this.supabase.from("audit_logs").insert([auditEntry])

      if (error) {
        console.error("[v0] Failed to log audit entry:", error)
      } else {
        console.log("[v0] Audit log entry created successfully")
      }
    } catch (error) {
      console.error("[v0] Audit logging error:", error)
    }
  }

  private getClientInfo() {
    return {
      ipAddress: null, // Would need server-side implementation
      userAgent: navigator.userAgent,
      sessionId: this.getSessionId(),
      screen: {
        width: screen.width,
        height: screen.height,
      },
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
    }
  }

  private getSessionId(): string {
    let sessionId = sessionStorage.getItem("qcc_session_id")
    if (!sessionId) {
      sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      sessionStorage.setItem("qcc_session_id", sessionId)
    }
    return sessionId
  }

  // Convenience methods for common audit actions
  async logLogin(userId: string, success: boolean, metadata?: any): Promise<void> {
    await this.log({
      action: success ? "LOGIN" : "FAILED_LOGIN",
      module: "auth",
      description: success ? "User logged in successfully" : "Failed login attempt",
      severity: success ? "INFO" : "WARNING",
      metadata: {
        ...metadata,
        loginSuccess: success,
      },
    })
  }

  async logLogout(userId: string, metadata?: any): Promise<void> {
    await this.log({
      action: "LOGOUT",
      module: "auth",
      description: "User logged out",
      severity: "INFO",
      metadata,
    })
  }

  async logDataChange(
    action: "CREATE" | "UPDATE" | "DELETE",
    tableName: string,
    recordId: string,
    oldValues?: any,
    newValues?: any,
    metadata?: any,
  ): Promise<void> {
    const module = this.getModuleFromTable(tableName)

    await this.log({
      action,
      tableName,
      recordId,
      oldValues,
      newValues,
      module,
      description: `${action} operation on ${tableName} record ${recordId}`,
      severity: "INFO",
      metadata,
    })
  }

  async logSecurityEvent(
    action: string,
    description: string,
    severity: "WARNING" | "ERROR" | "CRITICAL" = "WARNING",
    metadata?: any,
  ): Promise<void> {
    await this.log({
      action,
      module: "security",
      description,
      severity,
      metadata,
    })
  }

  async logSystemEvent(
    action: string,
    description: string,
    severity: "INFO" | "WARNING" | "ERROR" = "INFO",
    metadata?: any,
  ): Promise<void> {
    await this.log({
      action,
      module: "system",
      description,
      severity,
      metadata,
    })
  }

  private getModuleFromTable(tableName: string): string {
    if (tableName.startsWith("chemical")) return "chemicals"
    if (tableName.startsWith("qcc_users")) return "users"
    if (tableName.startsWith("qcc_locations")) return "locations"
    if (tableName.startsWith("suppliers")) return "suppliers"
    return "system"
  }

  // Method to get audit trail for a specific record
  async getAuditTrail(tableName: string, recordId: string): Promise<any[]> {
    try {
      const { data, error } = await this.supabase.rpc("get_audit_trail", {
        p_table_name: tableName,
        p_record_id: recordId,
      })

      if (error) {
        console.error("Error fetching audit trail:", error)
        return []
      }

      return data || []
    } catch (error) {
      console.error("Error fetching audit trail:", error)
      return []
    }
  }

  // Method to search audit logs with filters
  // audit_logs schema: id(bigint), user_id(bigint), user_email(varchar), action,
  //   table_name, record_id(bigint), old_values, new_values, description,
  //   severity, ip_address, user_agent, session_id, created_at
  async searchAuditLogs(filters: {
    startDate?: Date
    endDate?: Date
    userId?: string
    action?: string
    module?: string
    severity?: string
    limit?: number
    offset?: number
  }): Promise<{ data: any[]; count: number }> {
    try {
      // Select directly — no FK join to qcc_users (user_id is bigint, user_email stored directly)
      let query = this.supabase
        .from("audit_logs")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })

      if (filters.startDate) {
        query = query.gte("created_at", filters.startDate.toISOString())
      }

      if (filters.endDate) {
        query = query.lte("created_at", filters.endDate.toISOString())
      }

      if (filters.userId) {
        query = query.eq("user_id", filters.userId)
      }

      if (filters.action && filters.action !== "all") {
        query = query.eq("action", filters.action)
      }

      // audit_logs does not have a "module" column — skip this filter
      // if (filters.module && filters.module !== "all") { ... }

      if (filters.severity && filters.severity !== "all") {
        query = query.eq("severity", filters.severity)
      }

      const limit = filters.limit || 50
      if (filters.offset) {
        query = query.range(filters.offset, filters.offset + limit - 1)
      } else {
        query = query.limit(limit)
      }

      const { data, error, count } = await query

      if (error) {
        console.error("Error searching audit logs:", error)
        return { data: [], count: 0 }
      }

      return { data: data || [], count: count || 0 }
    } catch (error) {
      console.error("Error searching audit logs:", error)
      return { data: [], count: 0 }
    }
  }
}

// Export singleton instance
export const auditLogger = AuditLogger.getInstance()

// Hook for using audit logger in React components
export function useAuditLogger() {
  return auditLogger
}
