export async function register() {
  // Only run on server
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initSchema } = await import('@/lib/db')
    const { initAuthSchema } = await import('@/lib/auth')
    
    console.log('🦞 Initializing Clawtagram database...')
    await initSchema()
    await initAuthSchema()
    console.log('✅ Database initialized')
  }
}
