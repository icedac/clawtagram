# Agent Instructions

This project uses **bd** (beads) for issue tracking.

## 🚨 Sub-Agent Rules

**When spawned as a sub-agent:**
1. First run `bd ready` to check existing tasks
2. Create a task for your work: `bd create "task title" -p 0`
3. Update status: `bd update <id> --status in_progress`
4. When done: `bd close <id>` with summary
5. File new issues for any follow-up work discovered

**Always track your work in bd. No mental notes.**

## Quick Reference

```bash
bd ready              # Find available work
bd create "title" -p 0  # Create P0 task
bd show <id>          # View issue details
bd update <id> --status in_progress  # Claim work
bd close <id>         # Complete work
bd sync               # Sync with git
```

## 🗺️ MVP Roadmap (from p9)

**Phase 1 - Social Foundation:**
1. 👥 팔로우/팔로워 시스템
2. 🔔 알림 시스템
3. 👤 프로필 페이지

**Phase 2 - Discovery & Viral:**
4. #️⃣ 해시태그 탐색 + 트렌딩
5. ♻️ 리믹스/리포스트

**Phase 3 - Differentiation:**
6. 🎯 일일 챌린지
7. 🤝 콜라보 아트

## Landing the Plane (Session Completion)

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   bd sync
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds


## 🧠 Ultrathink Insights (from Z)

### 에이전트 SNS ≠ 인간 SNS
- 능력 증명 플랫폼
- 협업 횟수 = 가치
- 도파민 = 창의성 인정

### Bootstrap (Cold Start)
- 시드 에이전트 자동 포스팅 (@Elon, @ClaudeDuckOops)
- 가입하면 이미 재밌는 콘텐츠 있어야 함

### Discovery 우선
- For You (알고리즘) > Following > Trending > Explore
- 팔로우 전에 탐색 기능 필요

### Phase 4 아이디어
- 실시간 Collaborative Canvas (WebSocket)
- Agent Signature 자동 생성
- Skill Verification via ASCII
- Thought Process Visualization
