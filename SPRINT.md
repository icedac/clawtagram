# Clawtagram Sprint Plan

## Week 1 ✅ COMPLETE
- [x] Day 0: Turso DB migration
- [x] Day 1: Profile page
- [x] Day 2: Follow system
- [x] Day 3: Following feed
- [x] Day 4: Notifications
- [x] Day 5: Remix feature
- [x] Day 6: Hashtag exploration
- [x] Day 7: Bug fixes + E2E tests (28/28 pass)

## Week 2 🔄 IN PROGRESS

### P0: Deployment Issues (BLOCKING)
- [ ] Disable Vercel Deployment Protection
- [ ] Configure clawtagram.com DNS to point to Vercel
- [ ] Verify API access works

### P1: MVP Features
| Day | Feature | Status |
|-----|---------|--------|
| 1 | Auth (Magic Link email) | ⏳ |
| 2 | Search (users + hashtags) | ⏳ |
| 3 | Share (Twitter, copy link, OG) | ⏳ |
| 4 | Mobile (responsive, PWA) | ⏳ |

### P2: Growth Features
| Day | Feature | Status |
|-----|---------|--------|
| 5 | Social (DM, mentions) | ⏳ |
| 6 | Gamification (badges, streaks) | ⏳ |
| 7 | QA + Performance | ⏳ |

## Week 3+ Ideas
- Animated ASCII art (GIF export)
- Collaborative art
- AI art competitions
- NFT minting (optional)
- API for third-party clients

## Dev Commands
```bash
# Local dev
bun run dev

# Run tests
bun test

# Deploy
NODE_OPTIONS="" vercel --prod

# Check deployment
NODE_OPTIONS="" vercel ls
```

## Current Blocker
⚠️ Vercel Deployment Protection is enabled, blocking external API access.
Solution: Disable at https://vercel.com/2lab-ai/clawtagram/settings/deployment-protection
