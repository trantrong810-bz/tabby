---
bump: patch
---

## User

## Developer

- Look up one account or type with `repo.getAccount`, `getAccountByUid`, `getAccountType` instead of scanning the whole list (3.5 ms to 0.02 ms at 1,000 accounts)
- Split `cookies-controller.ts`, `muse-setup.ts`, `alerts-setup.ts` and `browser-lookup.ts` out of `src/main/index.ts`; move the `Repository` interface to `src/shared/repository-contract.ts`
