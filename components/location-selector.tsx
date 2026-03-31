"use client"

import { useState, useEffect } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { MapPin, Building, Home } from "lucide-react"
import { usePermissions } from "@/lib/permissions"
import { createClient } from "@/lib/supabase/client"

interface Location {
  id: number
  name: string
  type: string
  region_id: number
  parent_location_id: number | null
  active: boolean
}

interface LocationSelectorProps {
  value?: number
  onValueChange: (value: number) => void
  placeholder?: string
  disabled?: boolean
  className?: string
}

export function LocationSelector({
  value,
  onValueChange,
  placeholder = "Select location",
  disabled = false,
  className,
}: LocationSelectorProps) {
  const { user, dataFilter } = usePermissions()
  const [locations, setLocations] = useState<Location[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadAccessibleLocations()
  }, [user])

  const loadAccessibleLocations = async () => {
    if (!user) return

    try {
      setLoading(true)
      const accessibleLocations = await dataFilter.getAccessibleLocations()
      setLocations(accessibleLocations)
    } catch (error) {
      console.error("Error loading accessible locations:", error)
    } finally {
      setLoading(false)
    }
  }

  const getLocationIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case "head_office":
        return <Building className="h-4 w-4" />
      case "regional":
        return <MapPin className="h-4 w-4" />
      case "district":
        return <Home className="h-4 w-4" />
      default:
        return <MapPin className="h-4 w-4" />
    }
  }

  const getLocationTypeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case "head_office":
        return "bg-primary/10 text-primary"
      case "regional":
        return "bg-secondary/10 text-secondary"
      case "district":
        return "bg-muted/10 text-muted-foreground"
      default:
        return "bg-muted/10 text-muted-foreground"
    }
  }

  if (loading) {
    return (
      <Select disabled>
        <SelectTrigger className={className}>
          <SelectValue placeholder="Loading locations..." />
        </SelectTrigger>
      </Select>
    )
  }

  return (
    <Select 
      value={value ? value.toString() : ""} 
      onValueChange={(val) => {
        if (val && val !== "") {
          onValueChange(Number.parseInt(val))
        }
      }} 
      disabled={disabled}
    >
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {locations.length === 0 ? (
          <SelectItem value="no-access" disabled>
            No accessible locations
          </SelectItem>
        ) : (
          locations.map((location) => (
            <SelectItem key={location.id} value={location.id.toString()}>
              <div className="flex items-center gap-2 w-full">
                {getLocationIcon(location.type)}
                <span className="flex-1">{location.name}</span>
                <Badge variant="outline" className={`text-xs ${getLocationTypeColor(location.type)}`}>
                  {location.type.replace("_", " ")}
                </Badge>
              </div>
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  )
}

interface LocationHierarchyDisplayProps {
  locationId: number
  showType?: boolean
  showHierarchy?: boolean
}

export function LocationHierarchyDisplay({
  locationId,
  showType = true,
  showHierarchy = false,
}: LocationHierarchyDisplayProps) {
  const [location, setLocation] = useState<Location | null>(null)
  const [hierarchy, setHierarchy] = useState<Location[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadLocationDetails()
  }, [locationId])

  const loadLocationDetails = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Get location details
      const { data: locationData, error: locationError } = await supabase
        .from("qcc_locations")
        .select("*")
        .eq("id", locationId)
        .single()

      if (locationError) throw locationError
      setLocation(locationData)

      // Get hierarchy if requested
      if (showHierarchy && locationData) {
        const hierarchyData = await buildLocationHierarchy(locationData)
        setHierarchy(hierarchyData)
      }
    } catch (error) {
      console.error("Error loading location details:", error)
    } finally {
      setLoading(false)
    }
  }

  const buildLocationHierarchy = async (location: Location): Promise<Location[]> => {
    const hierarchy: Location[] = [location]
    let currentLocation = location

    // Build hierarchy up to parent locations
    while (currentLocation.parent_location_id) {
      try {
        const supabase = createClient()
        const { data: parentData, error } = await supabase
          .from("qcc_locations")
          .select("*")
          .eq("id", currentLocation.parent_location_id)
          .single()

        if (error || !parentData) break

        hierarchy.unshift(parentData)
        currentLocation = parentData
      } catch (error) {
        break
      }
    }

    return hierarchy
  }

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading...</div>
  }

  if (!location) {
    return <div className="text-sm text-muted-foreground">Location not found</div>
  }

  return (
    <div className="flex items-center gap-2">
      {showHierarchy && hierarchy.length > 1 ? (
        <div className="flex items-center gap-1">
          {hierarchy.map((loc, index) => (
            <div key={loc.id} className="flex items-center gap-1">
              {index > 0 && <span className="text-muted-foreground">→</span>}
              <div className="flex items-center gap-1">
                {getLocationIcon(loc.type)}
                <span className="text-sm">{loc.name}</span>
                {showType && (
                  <Badge variant="outline" className={`text-xs ${getLocationTypeColor(loc.type)}`}>
                    {loc.type.replace("_", " ")}
                  </Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {getLocationIcon(location.type)}
          <span className="text-sm">{location.name}</span>
          {showType && (
            <Badge variant="outline" className={`text-xs ${getLocationTypeColor(location.type)}`}>
              {location.type.replace("_", " ")}
            </Badge>
          )}
        </div>
      )}
    </div>
  )

  function getLocationIcon(type: string) {
    switch (type.toLowerCase()) {
      case "head_office":
        return <Building className="h-4 w-4" />
      case "regional":
        return <MapPin className="h-4 w-4" />
      case "district":
        return <Home className="h-4 w-4" />
      default:
        return <MapPin className="h-4 w-4" />
    }
  }

  function getLocationTypeColor(type: string) {
    switch (type.toLowerCase()) {
      case "head_office":
        return "bg-primary/10 text-primary"
      case "regional":
        return "bg-secondary/10 text-secondary"
      case "district":
        return "bg-muted/10 text-muted-foreground"
      default:
        return "bg-muted/10 text-muted-foreground"
    }
  }
}
