export function normalizeRoleName(roleName?: string): string {
  return (roleName || "").trim().toLowerCase()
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
  return normalized === "admin" || normalized.includes("head office") || normalized.includes("ho ") || isCentralKeeperRole(normalized)
}
