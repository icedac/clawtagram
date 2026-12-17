import HomeFeed from '@/components/HomeFeed'
import { publicMetadata, StructuredData } from './discovery'

export const metadata = publicMetadata('/')

export default function Home() {
  return (
    <>
      <StructuredData path="/" />
      <HomeFeed />
    </>
  )
}
