# 獨立共照試用部署

此版只有程式及兩筆虛構個案。正式功能不上傳任何患者資料，且 API 僅接受 TEST 開頭的試用代碼。請勿在試用頁輸入實際病歷。

- Deploy this branch only in the independent **diabetes-controll-team** project. The same repository's GitHub Pages deployment still uses its own branch and is not changed.
- Enable Netlify Identity **Invite only**. No credentials are checked into Git. Invite only explicitly approved testers and do not grant project-admin access to app users.
- Assign exactly one of doctor, dietitian or educator in the Identity dashboard for an approved tester. On the first authenticated request from a confirmed account the server provisions a membership from the verified Identity ID and assigned role. The API requires both the current verified role and an active matching membership on every request; deleting that role or deactivating the database row prevents future access. An inactive row cannot be reactivated by login.
- Netlify applies the SQL migration through Netlify Database on deploy. Confirm the database and migrations in the project dashboard. Verify uninvited/unauthenticated denial, three role logins, edit, refresh, reload on another device, and version conflict with synthetic notes before discussing any production data migration.
