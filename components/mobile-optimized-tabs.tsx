"use client"

import { useState } from "react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

interface MobileOptimizedTabsProps {
  tabs: Array<{
    value: string
    label: string
    content: React.ReactNode
    hidden?: boolean
  }>
  defaultValue: string
}

export function MobileOptimizedTabs({ tabs, defaultValue }: MobileOptimizedTabsProps) {
  const [isOpen, setIsOpen] = useState(false)
  const activeTab = tabs.find(tab => tab.value === defaultValue)

  const visibleTabs = tabs.filter(tab => !tab.hidden)

  return (
    <Tabs defaultValue={defaultValue} className="w-full">
      {/* Mobile: Dropdown view */}
      <div className="md:hidden mb-4">
        <Button
          variant="outline"
          className="w-full justify-between"
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className="text-sm">{activeTab?.label || "Select module"}</span>
          <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")} />
        </Button>
        {isOpen && (
          <div className="mt-2 border border-border rounded-md bg-card overflow-hidden">
            {visibleTabs.map((tab) => (
              <button
                key={tab.value}
                onClick={() => {
                  // This will be handled by TabsTrigger
                  setIsOpen(false)
                }}
                className="w-full text-left px-4 py-2.5 text-sm border-b border-border last:border-b-0 hover:bg-muted transition-colors"
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop: Horizontal scroll tabs */}
      <div className="hidden md:block border-b border-border overflow-x-auto">
        <TabsList className="inline-flex w-full gap-1 bg-transparent p-0 h-auto border-b-0">
          {visibleTabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="data-[state=active]:bg-background data-[state=active]:text-foreground rounded-none border-b-2 border-transparent data-[state=active]:border-primary px-4 py-2.5 text-sm font-medium"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {/* Tab content */}
      {visibleTabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="mt-4 md:mt-6">
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  )
}
