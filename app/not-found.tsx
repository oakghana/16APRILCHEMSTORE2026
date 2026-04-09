"use client"

import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Home, RefreshCw, Undo2, HeartHandshake, Mail, Phone } from "lucide-react"

export default function NotFound() {
  const router = useRouter()

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#fff8ee_0%,_#fff2df_45%,_#f6f0e8_100%)] px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <section className="rounded-3xl border border-amber-200/70 bg-white/80 backdrop-blur-sm shadow-xl p-6 sm:p-10">
          <div className="mb-4 flex items-center gap-3">
            <Image
              src="/logo.png"
              alt="QCC CHEMSTORE"
              width={40}
              height={40}
              className="rounded"
            />
            <p className="text-base sm:text-lg font-semibold text-slate-900">QCC CHEMSTORE</p>
          </div>

          <div className="mb-6 flex items-center gap-3 text-amber-700">
            <div className="rounded-full bg-amber-100 p-2">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold uppercase tracking-wide">You are safe here</p>
          </div>

          <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 leading-tight">We could not find this page</h1>
          <p className="mt-3 text-slate-700 text-base sm:text-lg">
            This page does not exist in the QCC CHEMSTORE app. It may be removed, renamed, or the link may be incorrect.
          </p>

          <div className="mt-6 rounded-2xl border border-amber-100 bg-amber-50/80 p-4 text-slate-800">
            <p className="font-semibold">What you can do next:</p>
            <p className="mt-1 text-sm sm:text-base">
              Refresh this page, go back to the previous page, or return to Home. If this keeps happening, please contact Head Of IT/ITM.
            </p>
            <div className="mt-3 space-y-1 text-sm sm:text-base">
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-amber-700" />
                <span>info@qccgh.com</span>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-amber-700" />
                <span>0208161477</span>
              </p>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Button
              type="button"
              variant="outline"
              className="h-11 border-amber-300 hover:bg-amber-50"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>

            <Button
              type="button"
              variant="outline"
              className="h-11 border-slate-300 hover:bg-slate-50"
              onClick={() => router.back()}
            >
              <Undo2 className="h-4 w-4 mr-2" />
              Go Back
            </Button>

            <Button asChild className="h-11 bg-emerald-600 hover:bg-emerald-700 text-white">
              <Link href="/">
                <Home className="h-4 w-4 mr-2" />
                Home
              </Link>
            </Button>
          </div>

          <p className="mt-6 text-xs sm:text-sm text-slate-600">
            Error code: 404 | If you need help, contact Head Of IT/ITM.
          </p>
        </section>
      </div>
    </main>
  )
}
