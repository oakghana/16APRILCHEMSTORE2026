import { createBrowserClient } from "@supabase/ssr"

function createMockQueryResult() {
  return { data: [], error: null, count: 0 }
}

function createMockQueryBuilder(): any {
  const builder: any = {}

  const chainableMethods = [
    "select",
    "insert",
    "update",
    "delete",
    "upsert",
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "like",
    "ilike",
    "in",
    "contains",
    "containedBy",
    "is",
    "not",
    "or",
    "filter",
    "order",
    "limit",
    "range",
    "match",
  ]

  for (const method of chainableMethods) {
    builder[method] = () => builder
  }

  builder.single = () => Promise.resolve({ data: null, error: null })
  builder.maybeSingle = () => Promise.resolve({ data: null, error: null })

  builder.then = (resolve: (value: any) => any) => Promise.resolve(createMockQueryResult()).then(resolve)
  builder.catch = (reject: (reason: any) => any) => Promise.resolve(createMockQueryResult()).catch(reject)
  builder.finally = (onFinally: () => void) => Promise.resolve(createMockQueryResult()).finally(onFinally)

  return builder
}

// Check if Supabase environment variables are available
export const isSupabaseConfigured =
  typeof process.env.NEXT_PUBLIC_SUPABASE_URL === "string" &&
  process.env.NEXT_PUBLIC_SUPABASE_URL.length > 0 &&
  typeof process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "string" &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.length > 0

export function createClient() {
  if (!isSupabaseConfigured) {
    // Return a mock client that does nothing during build/SSG
    // This prevents build failures when env vars aren't available
    const mockClient = {
      from: () => createMockQueryBuilder(),
      auth: {
        getUser: () => Promise.resolve({ data: { user: null }, error: null }),
        getSession: () => Promise.resolve({ data: { session: null }, error: null }),
        signInWithPassword: () => Promise.resolve({ data: null, error: { message: "Supabase not configured" } }),
        signOut: () => Promise.resolve({ error: null }),
      },
    }
    return mockClient as any
  }

  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
}

let supabaseInstance: ReturnType<typeof createBrowserClient> | null = null

export function getSupabaseClient() {
  if (!isSupabaseConfigured) {
    return createClient()
  }
  if (!supabaseInstance) {
    supabaseInstance = createClient() as ReturnType<typeof createBrowserClient>
  }
  return supabaseInstance
}
