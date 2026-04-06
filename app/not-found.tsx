import Link from "next/link"
import { Button } from "@/components/ui/button"
import { AlertTriangle } from "lucide-react"

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 px-4">
      <div className="text-center max-w-md">
        {/* Icon */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <div className="absolute inset-0 bg-red-100 rounded-full blur-xl opacity-50"></div>
            <div className="relative bg-red-50 rounded-full p-6">
              <AlertTriangle className="w-16 h-16 text-red-600" />
            </div>
          </div>
        </div>

        {/* Content */}
        <h1 className="text-6xl font-bold text-slate-900 mb-2">404</h1>
        <p className="text-2xl font-semibold text-slate-800 mb-2">Page Not Found</p>
        <p className="text-slate-600 mb-8">
          Sorry, we couldn&apos;t find the page you&apos;re looking for. It may have been moved or deleted.
        </p>

        {/* Error Details */}
        <div className="bg-slate-100 rounded-lg p-4 mb-8 text-left">
          <p className="text-sm font-mono text-slate-600">
            <span className="text-slate-500">Error:</span> Resource not available
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-4 justify-center">
          <Button
            asChild
            size="lg"
            className="bg-green-600 hover:bg-green-700"
          >
            <Link href="/">
              Return to Dashboard
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            className="border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            <Link href="/">
              Go Back Home
            </Link>
          </Button>
        </div>

        {/* Additional Help */}
        <div className="mt-12 pt-8 border-t border-slate-200">
          <p className="text-sm text-slate-600 mb-4">
            Need help? Here are some helpful links:
          </p>
          <div className="flex justify-center gap-6 text-sm">
            <Link
              href="/"
              className="text-green-600 hover:text-green-700 font-medium"
            >
              Home
            </Link>
            <Link
              href="/auth/login"
              className="text-green-600 hover:text-green-700 font-medium"
            >
              Login
            </Link>
            <a
              href="mailto:support@qccgh.com"
              className="text-green-600 hover:text-green-700 font-medium"
            >
              Support
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
