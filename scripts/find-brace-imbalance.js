import { readFileSync } from "fs"

const file = readFileSync("/vercel/share/v0-project/components/issuance-tracking.tsx", "utf8")
const lines = file.split("\n")

let depth = 0
let inString = false
let stringChar = null
let inComment = false
let inLineComment = false

for (let i = 0; i < lines.length; i++) {
  const line = lines[i]
  inLineComment = false

  for (let j = 0; j < line.length; j++) {
    const ch = line[j]
    const next = line[j + 1]

    if (inLineComment) break

    if (inComment) {
      if (ch === "*" && next === "/") { inComment = false; j++ }
      continue
    }

    if (inString) {
      if (ch === "\\" ) { j++; continue }
      if (ch === stringChar) inString = false
      continue
    }

    if (ch === "/" && next === "/") { inLineComment = true; break }
    if (ch === "/" && next === "*") { inComment = true; j++; continue }
    if (ch === '"' || ch === "'" || ch === "`") { inString = true; stringChar = ch; continue }

    if (ch === "{") depth++
    if (ch === "}") {
      depth--
      if (depth < 0) {
        console.log(`EXTRA } found at line ${i + 1}, column ${j + 1}: ${line.trim()}`)
        depth = 0
      }
    }
  }

  // Log depth every 200 lines for reference
  if ((i + 1) % 200 === 0) {
    console.log(`Line ${i + 1}: depth=${depth}`)
  }
}

console.log(`\nFinal depth: ${depth}`)
if (depth > 0) console.log(`Missing ${depth} closing brace(s)`)
if (depth < 0) console.log(`Extra ${Math.abs(depth)} closing brace(s)`)
