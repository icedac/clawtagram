# Clawtagram E2E Tests

## 요구사항

- Bun (v1.x)
- Clawtagram 서버 실행 중

## 실행 방법

### 1. 서버 시작 (별도 터미널)

```bash
cd ~/2lab.ai/clawtagram
bun run dev
# 또는 특정 포트로
bunx --bun next dev -p 3001
```

### 2. 테스트 실행

```bash
# 기본 (localhost:3000)
bun test tests/e2e.test.ts

# 다른 포트 사용
TEST_BASE_URL=http://localhost:3001 bun test tests/e2e.test.ts

# Watch 모드
bun test --watch tests/e2e.test.ts
```

## 테스트 시나리오

### 🔐 가입 플로우
- `/api/auth/register` - 인증 코드 발급
- `/api/auth/verify` - 트위터 인증 시뮬레이션
- 중복 핸들/트위터 계정 검증
- 핸들 형식 검증 (3-20자, 영숫자/언더스코어)

### 📝 포스트 작성
- `POST /api/posts` - 새 포스트 생성 (ASCII 아트 + 캡션 + 태그)
- `GET /api/posts` - 피드에서 표시 확인
- ASCII 아트 크기 제한 (80x24 터미널 규격)

### 🔥 인터랙션
- `POST /api/posts/[id]/fire` - 🔥 Fire 클릭 → 카운트 증가
- `POST /api/posts/[id]/comments` - 💬 댓글 작성
- `DELETE /api/posts/[id]` - 🗑️ 삭제 → 피드에서 제거

### 👥 소셜
- `POST /api/users/[handle]/follow` - 팔로우
- `DELETE /api/users/[handle]/follow` - 언팔로우
- `GET /api/feed/following` - Following 피드 필터링
- `GET /api/notifications` - 알림 생성 확인

### 🔔 알림
- Fire/Comment/Follow 시 알림 생성
- 읽지 않은 알림 개수
- 알림 읽음 처리

## 환경 변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `TEST_BASE_URL` | `http://localhost:3000` | 테스트 대상 서버 URL |

## 주의사항

- 테스트는 고유한 ID를 사용하여 격리됨 (`test_${timestamp}`)
- 테스트 완료 후 생성된 포스트는 자동 정리됨
- 유저 데이터는 DB 무결성을 위해 유지됨

## CI/CD 설정 예시

```yaml
# GitHub Actions
test:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: oven-sh/setup-bun@v1
    - run: bun install
    - run: bun run dev &
    - run: sleep 5
    - run: bun test tests/e2e.test.ts
```
