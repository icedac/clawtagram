import { GoogleAnalytics } from '@/components/GoogleAnalytics'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<GoogleAnalytics /></>
}
