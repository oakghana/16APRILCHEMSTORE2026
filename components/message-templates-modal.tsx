"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Trash2, Plus, Edit2, Copy, Loader2, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import type { QCCUser } from "@/lib/auth"

interface Template {
  id: string
  name: string
  description: string
  content_template: string
  category: string
  active: boolean
  created_by: number
}

interface MessageTemplatesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentUser: QCCUser | null
  onSelectTemplate?: (template: Template) => void
}

const CATEGORIES = [
  "General Update",
  "Stock Alert",
  "Safety Notice",
  "Schedule Change",
  "Training",
  "Maintenance",
  "Emergency",
  "Other",
]

export function MessageTemplatesModal({
  open,
  onOpenChange,
  currentUser,
  onSelectTemplate,
}: MessageTemplatesModalProps) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [deactivatedTemplates, setDeactivatedTemplates] = useState<Template[]>([])
  const [showDeactivated, setShowDeactivated] = useState(false)
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<"list" | "create" | "edit">("list")
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    content_template: "",
    category: "",
  })

  useEffect(() => {
    if (open) {
      loadTemplates()
    }
  }, [open])

  const loadTemplates = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      const { data, error } = await supabase
        .from("message_templates")
        .select("*")
        .eq("active", true)
        .order("created_at", { ascending: false })

      if (error) throw error

      setTemplates(data || [])
    } catch (error) {
      console.error("Error loading templates:", error)
      toast.error("Failed to load templates")
    } finally {
      setLoading(false)
    }
  }

  const handleCreateTemplate = async () => {
    if (
      !formData.name.trim() ||
      !formData.content_template.trim() ||
      !formData.category
    ) {
      toast.error("Please fill in all required fields")
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()

      const { error } = await supabase.from("message_templates").insert({
        name: formData.name,
        description: formData.description,
        content_template: formData.content_template,
        category: formData.category,
        created_by: currentUser?.id,
        active: true,
      })

      if (error) throw error

      toast.success("Template created successfully")
      setFormData({
        name: "",
        description: "",
        content_template: "",
        category: "",
      })
      setMode("list")
      await loadTemplates()
    } catch (error) {
      console.error("Error creating template:", error)
      toast.error("Failed to create template")
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm("Are you sure you want to deactivate this template?")) return

    try {
      const supabase = createClient()

      const { error } = await supabase
        .from("message_templates")
        .update({ active: false })
        .eq("id", templateId)

      if (error) throw error

      toast.success("Template deactivated successfully")
      await loadTemplates()
    } catch (error) {
      console.error("Error deactivating template:", error)
      toast.error("Failed to deactivate template")
    }
  }

  const loadDeactivatedTemplates = async () => {
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      const { data, error } = await supabase
        .from("message_templates")
        .select("*")
        .eq("active", false)
        .order("created_at", { ascending: false })
      if (error) throw error
      setDeactivatedTemplates(data || [])
    } catch {
      toast.error("Failed to load deactivated templates")
    } finally {
      setDeactivatedLoading(false)
    }
  }

  const handleRestoreTemplate = async (templateId: string, templateName: string) => {
    if (!confirm(`Restore "${templateName}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("message_templates")
        .update({ active: true })
        .eq("id", templateId)
      if (error) throw error
      toast.success(`"${templateName}" has been restored successfully.`)
      loadDeactivatedTemplates()
      await loadTemplates()
    } catch {
      toast.error("Failed to restore template")
    }
  }

  const handleSelectTemplate = (template: Template) => {
    if (onSelectTemplate) {
      onSelectTemplate(template)
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Message Templates</DialogTitle>
          <DialogDescription>
            {mode === "list" && "Browse and manage message templates"}
            {mode === "create" && "Create a new message template"}
            {mode === "edit" && "Edit message template"}
          </DialogDescription>
        </DialogHeader>

        {mode === "list" && (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Button
                onClick={() => {
                  setMode("create")
                  setFormData({ name: "", description: "", content_template: "", category: "" })
                }}
                className="gap-2"
              >
                <Plus className="w-4 h-4" />
                New Template
              </Button>
              <button
                onClick={() => {
                  const next = !showDeactivated
                  setShowDeactivated(next)
                  if (next) loadDeactivatedTemplates()
                }}
                className="text-sm text-muted-foreground hover:text-foreground underline underline-offset-2"
              >
                {showDeactivated ? "Show Active" : "Show Deactivated"}
              </button>
            </div>

            {!showDeactivated ? (
              loading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : templates.length === 0 ? (
                <Card>
                  <CardContent className="pt-6 text-center text-muted-foreground">
                    No templates available yet
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {templates.map((template) => (
                    <Card key={template.id} className="cursor-pointer hover:bg-slate-50">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <CardTitle className="text-base">{template.name}</CardTitle>
                            {template.description && (
                              <CardDescription>{template.description}</CardDescription>
                            )}
                          </div>
                          <Badge variant="outline">{template.category}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="text-sm text-muted-foreground whitespace-pre-wrap mb-4 line-clamp-2">
                          {template.content_template}
                        </div>
                        <div className="flex gap-2">
                          {onSelectTemplate && (
                            <Button size="sm" variant="outline" className="gap-2" onClick={() => handleSelectTemplate(template)}>
                              <Copy className="w-4 h-4" />
                              Use Template
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-2"
                            onClick={() => {
                              setEditingTemplate(template)
                              setFormData({
                                name: template.name,
                                description: template.description,
                                content_template: template.content_template,
                                category: template.category,
                              })
                              setMode("edit")
                            }}
                          >
                            <Edit2 className="w-4 h-4" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-2 text-red-600 hover:text-red-700"
                            onClick={() => handleDeleteTemplate(template.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                            Deactivate
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )
            ) : (
              deactivatedLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : deactivatedTemplates.length === 0 ? (
                <Card>
                  <CardContent className="pt-6 text-center text-muted-foreground">
                    No deactivated templates
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {deactivatedTemplates.map((template) => (
                    <Card key={template.id} className="opacity-70">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <CardTitle className="text-base">{template.name}</CardTitle>
                            {template.description && (
                              <CardDescription>{template.description}</CardDescription>
                            )}
                          </div>
                          <Badge variant="secondary">{template.category}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="text-sm text-muted-foreground whitespace-pre-wrap mb-4 line-clamp-2">
                          {template.content_template}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-2 text-primary border-primary/30 hover:bg-primary/10"
                          onClick={() => handleRestoreTemplate(template.id, template.name)}
                        >
                          <RotateCcw className="w-4 h-4" />
                          Restore
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )
            )}
          </div>
        )}

        {(mode === "create" || mode === "edit") && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="template-name">Template Name *</Label>
              <Input
                id="template-name"
                placeholder="e.g., Stock Alert Template"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-description">Description</Label>
              <Input
                id="template-description"
                placeholder="Describe when to use this template"
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-category">Category *</Label>
              <Select
                value={formData.category}
                onValueChange={(value) =>
                  setFormData({ ...formData, category: value })
                }
              >
                <SelectTrigger id="template-category">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-content">Message Content *</Label>
              <Textarea
                id="template-content"
                placeholder="Enter the message template content..."
                className="min-h-48"
                value={formData.content_template}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    content_template: e.target.value,
                  })
                }
              />
              <p className="text-xs text-muted-foreground">
                Tip: You can use placeholders like {'{'}recipient_name{'}'} or {'{'}date{'}'}
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setMode("list")}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateTemplate}
                disabled={loading}
                className="gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    {mode === "create" ? "Create Template" : "Update Template"}
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
