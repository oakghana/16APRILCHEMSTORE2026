import { ResearchLabLoginForm } from "@/components/research-lab-login-form"
import { Metadata } from "next"

export const metadata: Metadata = {
  title: "Research Lab Login - CHEMSTORE",
  description: "Sign in to your research lab chemical tracking account",
}

export default function ResearchLabLoginPage() {
  return <ResearchLabLoginForm />
}
