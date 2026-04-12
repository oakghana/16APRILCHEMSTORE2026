export function normalizeRoleName(roleName?: string): string {
  return (roleName || "").trim().toLowerCase()
}

function matchesRole(roleName: string | undefined, aliases: string[]): boolean {
  const normalized = normalizeRoleName(roleName)
  return aliases.includes(normalized)
}

const ADMIN_ROLE_ALIASES = ["admin", "administrator"]
const DISTRICT_OFFICER_ROLE_ALIASES = ["district officer"]
const ZONAL_ROLE_ALIASES = ["zonal officer", "zonal head"]
const REGIONAL_MANAGER_ROLE_ALIASES = ["regional manager"]
const REGIONAL_STORE_KEEPER_ROLE_ALIASES = ["regional store keeper", "regional storekeeper"]
const HEAD_OFFICE_HOD_ROLE_ALIASES = ["head office head of department", "head office hod"]
const HEAD_OFFICE_EXECUTIVE_ROLE_ALIASES = ["head office executive", "ho executive"]
const HEAD_OFFICE_ACCOUNT_HEAD_ROLE_ALIASES = ["head office account head", "head office accounts head", "ho account head"]
const INSPECTOR_ROLE_TO_DEPARTMENT: Record<string, string> = {
  "audit inspector": "Audit",
  "procurement inspector": "Procurement",
  "security inspector": "Security",
  "security manager": "Security",
  "security role": "Security",
  "user department inspector": "User Department",
}

export function isAdminRole(roleName?: string): boolean {
  return matchesRole(roleName, ADMIN_ROLE_ALIASES)
}

export function isDistrictOfficerRole(roleName?: string): boolean {
  return matchesRole(roleName, DISTRICT_OFFICER_ROLE_ALIASES)
}

export function isZonalRole(roleName?: string): boolean {
  return matchesRole(roleName, ZONAL_ROLE_ALIASES)
}

export function isRegionalManagerRole(roleName?: string): boolean {
  return matchesRole(roleName, REGIONAL_MANAGER_ROLE_ALIASES)
}

export function isRegionalStoreKeeperRole(roleName?: string): boolean {
  return matchesRole(roleName, REGIONAL_STORE_KEEPER_ROLE_ALIASES)
}

export function isHeadOfficeHodRole(roleName?: string): boolean {
  return matchesRole(roleName, HEAD_OFFICE_HOD_ROLE_ALIASES)
}

export function isHeadOfficeExecutiveRole(roleName?: string): boolean {
  return matchesRole(roleName, HEAD_OFFICE_EXECUTIVE_ROLE_ALIASES)
}

export function isHeadOfficeAccountHeadRole(roleName?: string): boolean {
  return matchesRole(roleName, HEAD_OFFICE_ACCOUNT_HEAD_ROLE_ALIASES)
}

export function getInspectionDepartmentForRole(roleName?: string): string | null {
  const normalized = normalizeRoleName(roleName)
  return INSPECTOR_ROLE_TO_DEPARTMENT[normalized] || null
}

export function isInspectorRole(roleName?: string): boolean {
  return getInspectionDepartmentForRole(roleName) !== null
}

export function isNsawamStoreKeeperRole(roleName?: string): boolean {
  const normalized = normalizeRoleName(roleName)
  const isNsawam = normalized.includes("nsawam")
  const isStoreKeeper = normalized.includes("store keeper") || normalized.includes("stores keeper")
  return isNsawam && isStoreKeeper
}

export function isCentralKeeperRole(roleName?: string): boolean {
  const normalized = normalizeRoleName(roleName)
  const centralRoleAliases = [
    "head office central stores keeper",
    "head office central store keeper",
    "ho central stores keeper",
    "ho central store keeper",
  ]

  return centralRoleAliases.includes(normalized) || isNsawamStoreKeeperRole(normalized)
}

export function isHeadOfficeScopeRole(roleName?: string): boolean {
  const normalized = normalizeRoleName(roleName)
  return isAdminRole(normalized) || normalized.includes("head office") || normalized.includes("ho ") || isCentralKeeperRole(normalized)
}
