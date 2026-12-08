# Error codes (generated)

Every error OPEX returns is `application/problem+json` with a stable `code` (except the OAuth token endpoint, which uses RFC 6749 `error`). Match on `code`, never on `detail` (that text is for people and may change). Validation errors add `issues: [{ path, message }]`.

Generated from the route contracts by `pnpm docs:api`; do not edit.

| Code | HTTP | Meaning | Routes |
|---|---|---|---|
| `AI_CREDIT_EXHAUSTED` | 402 | The prepaid AI credit is spent; the vendor tops it up. / The prepaid AI credit is spent (`balanceUsd`); the vendor tops it up. | 7 routes |
| `AI_FAILED` | 502 | The AI service failed or declined; try again. / The AI service failed or declined; try again (nothing was saved). / The provider refused (wrong key) or did not answer. | 8 routes |
| `AI_IMAGE_OFF` | 503 | No image service is set up (Settings → AI). | `POST /v1/manage/blog/ai/cover` |
| `AI_NO_INPUT` | 400 | No links (links mode) or no topic (topic mode), or none of the links could be read. | `POST /v1/manage/blog/ai/draft` |
| `AI_NO_KEY` | 400 | No key was given and none is saved for that provider. | `POST /v1/manage/ai/models` |
| `AI_NO_SEARCH` | 400 | Topic mode needs Claude (Anthropic) as the AI service. | `POST /v1/manage/blog/ai/draft` |
| `AI_OFF` | 503 | No AI service is set up (Settings → AI, or ANTHROPIC_API_KEY on the server). | 7 routes |
| `ARCHIVED` | 409 | The post is archived. | `POST /v1/manage/blog/posts/:id/publish`<br>`PUT /v1/manage/blog/posts/:id` |
| `BACKUP_RUNNING` | 409 | Another backup is still running. | `POST /v1/manage/backups` |
| `BAD_BASE_REVISION` | 400 | A base_revision_id does not belong to the item's entry. | `POST /v1/partner/change-requests` |
| `BAD_CROP` | 400 | The crop rectangle falls outside the rotated image. | `POST /v1/manage/media/:id/edit` |
| `BAD_MERGE` | 400 | Same ticket, or the target was itself merged. | `POST /v1/manage/tickets/:ref/merge` |
| `BAD_TOKEN` | 400, 403 | Wrong token. / The messenger refused the token or could not be reached. | 14 routes |
| `BASE_REQUIRED` | 400 | No new base revision for one of the entries. | `POST /v1/partner/change-requests/:id/resubmit` |
| `CAD_REJECTED` | 400 | Not STEP/GLB, unreadable, empty, too large, too many triangles or too slow (`detail` says which). | `POST /v1/manage/catalogue/parts`<br>`POST /v1/manage/catalogue/tube/models` |
| `CHALLENGE_FAILED` | 403 | TURNSTILE_SECRET is set and the token is missing or invalid. | `POST /v1/delivery/forms/:slug` |
| `CHAT_FAILED` | 502 | The messenger refused or could not be reached (the reason is in detail). / The messenger could not be reached. | `GET /v1/manage/helpdesk/bots/:channel/chats`<br>`POST /v1/manage/me/prefs/test` |
| `COMMENTS_CLOSED` | 403 | Comments are off for the blog or closed on this post. | `POST /v1/delivery/blog/comments` |
| `CONFLICT_BASE_REVISION` | 409, 412 | With apply: the draft changed since the preview; preview again. / The catalogue draft changed; reload. / The parts draft changed; reload. | 8 routes |
| `CR_STATE` | 409 | Not in a state that allows this. / Not pending review. / Not approved. | `POST /v1/manage/change-requests/:id/amend`<br>`POST /v1/manage/change-requests/:id/approve`<br>`POST /v1/manage/change-requests/:id/publish`<br>`POST /v1/manage/change-requests/:id/reject`<br>`POST /v1/partner/change-requests/:id/resubmit`<br>`POST /v1/partner/change-requests/:id/withdraw` |
| `CSRF` | 403 | Missing or wrong X-CSRF-Token. | 114 routes |
| `EMAIL_REQUIRED` | 400 | The blog asks for an email. | `POST /v1/delivery/blog/comments` |
| `EMAIL_TAKEN` | 409 | An account with this email exists. | `PATCH /v1/manage/operators/:id`<br>`POST /v1/manage/operators`<br>`POST /v1/manage/partners/:id/users` |
| `ESCALATION` | 403 | You cannot give a role with permissions you do not have. / The operator has permissions you do not have (a super admin can only be managed by a super admin). / A role change needs users.permissions; you cannot give a role with permissions you do not have, nor manage an operator who has more than you. | 8 routes |
| `EXPIRY_PAST` | 400 | access_expires_at is not in the future (disable the account to stop access now). | `PATCH /v1/manage/operators/:id`<br>`POST /v1/manage/operators` |
| `FIELD_LOCKED` | 403 | A locked field changed and you are not a super admin (`paths` lists them). / An item touches a locked or operator-only field. | `PATCH /v1/manage/entries/:type`<br>`POST /v1/partner/change-requests`<br>`PUT /v1/manage/entries/:type` |
| `FORBIDDEN` | 403 | Someone else's session and you are not a super admin. | `POST /v1/manage/sessions/:id/revoke` |
| `FORM_INVALID` | 400 | The draft has issues (or an unknown team key); `issues` lists them. | `POST /v1/manage/forms/:id/publish` |
| `GRANT_DENIED` | 403 | No read grant on this type. / No media.upload grant. / An item touches a field, locale or action you have no grant for. | `GET /v1/partner/content/:type`<br>`GET /v1/partner/content/:type/history`<br>`POST /v1/partner/change-requests`<br>`POST /v1/partner/change-requests/:id/withdraw`<br>`POST /v1/partner/media` |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | No Idempotency-Key header. | `POST /v1/partner/change-requests`<br>`POST /v1/partner/change-requests/:id/resubmit`<br>`POST /v1/partner/change-requests/:id/withdraw`<br>`POST /v1/partner/media`<br>`POST /v1/partner/previews` |
| `IDEMPOTENCY_KEY_REUSED` | 409 | The same Idempotency-Key with a different request. | `POST /v1/partner/change-requests`<br>`POST /v1/partner/change-requests/:id/resubmit`<br>`POST /v1/partner/change-requests/:id/withdraw`<br>`POST /v1/partner/media`<br>`POST /v1/partner/previews` |
| `IN_USE` | 409 | Live posts still use it. | `DELETE /v1/manage/blog/authors/:id`<br>`DELETE /v1/manage/blog/categories/:id`<br>`DELETE /v1/manage/blog/tags/:id` |
| `INVALID_CLIENT` | 400 | Unknown client, or redirect_uri not registered. | `GET /oauth/authorize`<br>`POST /oauth/authorize` |
| `INVALID_REQUEST` | 400 | Missing or malformed parameters. / Bad parameters or unknown stage. | `GET /oauth/authorize`<br>`POST /oauth/authorize` |
| `INVALID_SUBMISSION` | 400 | Some answers fail the form's rules; `issues` gives each field id and a code: required, invalid_email, invalid_phone, invalid_option, too_long, too_short, too_small, too_large, pattern, invalid_number, invalid_date, too_many_files, bad_file, unknown_field. | `POST /v1/delivery/forms/:slug` |
| `JOB_STATE` | 409 | The job is not running (finished, failed or superseded). | `POST /v1/render/jobs/:id/assets`<br>`POST /v1/render/jobs/:id/complete`<br>`POST /v1/render/jobs/:id/fail` |
| `KEY_TAKEN` | 400 | A team with this key exists. | `POST /v1/manage/teams` |
| `LAST_ADMIN` | 409 | The last active super admin cannot be deleted. / The last active super admin cannot be demoted or disabled. | `DELETE /v1/manage/operators/:id`<br>`PATCH /v1/manage/operators/:id` |
| `LICENSE_EXPIRED` | 403 | The licence has expired: the console is read-only until a new one is installed. | 107 routes |
| `MEDIA_NOT_CLEAN` | 400 | Some media is not scanned clean yet (`assets`). / Some media is not scanned clean yet. / A referenced image is not scanned clean yet. | `POST /v1/manage/blog/posts/:id/publish`<br>`POST /v1/manage/entries/:type/publish`<br>`POST /v1/manage/entries/:type/rollback` |
| `MEDIA_REJECTED` | 400 | Type not allowed, active content, unreadable, malware, or the scanner is down (`detail` says which). / The result failed inspection or the scanner is down. / Type not allowed, active content, unreadable file or malware (`detail` says which). | `POST /v1/manage/blog/ai/cover`<br>`POST /v1/manage/media`<br>`POST /v1/manage/media/:id/edit`<br>`POST /v1/partner/media`<br>`POST /v1/render/jobs/:id/assets` |
| `MFA_ENROLLED` | 409 | An authenticator is already set up. | `POST /v1/manage/auth/mfa/enroll` |
| `MODULE_NOT_LICENSED` | 403 | The route belongs to a module this install's licence does not include (`modules` lists it). / The partners module is not part of this install's licence. | 186 routes |
| `MOUNTING_REQUIRED` | 400 | Set the mounting first: a model is never placed by guess. / Set the mounting first: a part is never placed by guess. | `POST /v1/manage/catalogue/parts/:id/approve`<br>`POST /v1/manage/catalogue/tube/models/:id/approve` |
| `NETWORK_DENIED` | 403 | The caller's network is not in CONSOLE_ALLOWED_CIDRS. / The call does not come from the partner's allowed network (or mTLS certificate, when configured). | 195 routes |
| `NEWSLETTER_OFF` | 403 | The newsletter is switched off. | `POST /v1/delivery/blog/subscribe` |
| `NO_BOT` | 400 | The bot for this messenger is not set up. / The bot is not set up. | `GET /v1/manage/helpdesk/bots/:channel/chats`<br>`POST /v1/manage/me/prefs/test` |
| `NO_CHART` | 400 | None of the files could be read as a size chart (`warnings` says why). | `POST /v1/manage/catalogue/tube/import` |
| `NO_CHAT_ID` | 400 | You have no chat id for this messenger. | `POST /v1/manage/me/prefs/test` |
| `NO_DRAFT` | 400 | The entry has no draft. | `POST /v1/manage/render` |
| `NO_EMAIL` | 400 | The ticket has no customer email address. | `POST /v1/manage/tickets/:ref/replies` |
| `NO_FILE` | 400 | No file part. / Body is not application/octet-stream. | `POST /v1/manage/media`<br>`POST /v1/partner/media`<br>`POST /v1/render/jobs/:id/assets` |
| `NOT_A_BACKUP` | 400 | The file is not an OPEX backup, the key is wrong or it is damaged. | `POST /v1/manage/backups/restore` |
| `NOT_EDITABLE` | 400 | Not a raster image (SVG, PDF, video, font, 3D model). | `POST /v1/manage/media/:id/edit` |
| `NOT_FOUND` | 404 | No such session. / No such operator (or it was deleted). / No such operator. | 117 routes |
| `NOT_YOUR_POST` | 403 | The post was written by someone else and you lack blog.edit_others. / Someone else's post and you lack blog.edit_others. | `POST /v1/manage/blog/posts/:id/submit`<br>`POST /v1/manage/blog/posts/:id/translate`<br>`POST /v1/manage/translate/blog/:id`<br>`PUT /v1/manage/blog/posts/:id` |
| `NOTHING_LIVE` | 400 | No translation is enabled and complete (title, slug, body). | `POST /v1/manage/blog/posts/:id/publish` |
| `NOTHING_TO_CHANGE` | 400 | No fields given. | `PATCH /v1/manage/partners/:id` |
| `NOTHING_TO_PUBLISH` | 400 | No draft. | `POST /v1/manage/entries/:type/publish` |
| `OTHER_TENANT` | 400 | The backup belongs to another tenant. | `POST /v1/manage/backups/restore` |
| `PASSWORD_CHANGE_REQUIRED` | 403 | Signed in with a temporary password: change it (POST /v1/manage/auth/password) first. | 169 routes |
| `PATH_NOT_FOUND` | 400 | A path does not exist in the draft. / An item path does not exist in the draft. | `PATCH /v1/manage/entries/:type`<br>`POST /v1/partner/change-requests` |
| `POLICY_TOO_BROAD` | 400 | Auto-approve policies must name the content types they cover. | `POST /v1/manage/policies`<br>`PUT /v1/manage/policies/:id` |
| `PRIVATE_ADDRESS` | 400 | The URL resolves to an internal address (production). | `PUT /v1/manage/partners/:id/webhook` |
| `RATE_LIMITED` | 429 | More than 600 requests per minute from one IP. / More than 10 per minute per IP. / More than 6 per hour. | 229 routes |
| `ROLE_DENIED` | 403 | The caller lacks the `audit.read` permission (role + own additions − removals). / The caller lacks the `audit.export` permission (role + own additions − removals). / The caller lacks the `dashboard.read` permission (role + own additions − removals). | 169 routes |
| `ROLE_EXISTS` | 409 | The key is taken (or is a built-in role). | `POST /v1/manage/roles` |
| `ROLE_IN_USE` | 409 | Operators still have this custom role. | `DELETE /v1/manage/roles/:key` |
| `ROLE_LOCKED` | 403 | The super_admin role always has every permission. | `PUT /v1/manage/roles/:key` |
| `SAME_LANGUAGE` | 400 | A target is the source language. | `POST /v1/manage/translate/blog-taxonomy`<br>`POST /v1/manage/translate/blog/:id`<br>`POST /v1/manage/translate/entries/:type` |
| `SAME_PASSWORD` | 400 | The new password is the current one. | `POST /v1/manage/auth/password` |
| `SCANNER_UNAVAILABLE` | 503 | A file could not be virus-scanned; try again. | `POST /v1/delivery/forms/:slug` |
| `SCHEDULE_IN_PAST` | 400 | Less than one minute ahead. | `POST /v1/manage/entries/:type/schedule` |
| `SCOPE_DENIED` | 403 | The token lacks the scope this route needs. | 12 routes |
| `SELF_CHANGE` | 403 | Use Change your password for your own account. / You cannot delete yourself. / You cannot change your own role, status, email, expiry or MFA here. | `DELETE /v1/manage/operators/:id`<br>`PATCH /v1/manage/operators/:id`<br>`POST /v1/manage/operators/:id/reset-password`<br>`PUT /v1/manage/operators/:id/permissions` |
| `SEO_RUNNING` | 409 | A check is already running. | `POST /v1/manage/seo/run` |
| `SLUG_TAKEN` | 409 | A form with this address exists. / Another post uses (or used) this slug in that language. / Another post uses this slug. | 10 routes |
| `STEP_UP_REQUIRED` | 403 | No authenticator confirmation in the last 5 minutes (POST /v1/manage/auth/step-up, then retry). / A super admin changed a locked field without a fresh authenticator confirmation. / global.* entries need a fresh authenticator confirmation. | 37 routes |
| `SYSTEM_FORM` | 403 | Built-in forms (quote, contact) cannot be archived. | `POST /v1/manage/forms/:id/status` |
| `TOO_LARGE` | 400 | Larger than 25 MB. | `POST /v1/manage/media` |
| `TOO_MANY_COMMENTS` | 429 | Too many comments from this address lately. | `POST /v1/delivery/blog/comments` |
| `TOO_MANY_INQUIRIES` | 429 | This visitor IP sent more than the form's limit in 10 minutes. | `POST /v1/delivery/forms/:slug` |
| `TOO_MANY_LINKS` | 400 | More links than the blog allows. | `POST /v1/delivery/blog/comments` |
| `TUBE_CLOSURE` | 400 | A tube closure: approve it with `/v1/manage/catalogue/tube/models/:id/approve`. | `POST /v1/manage/catalogue/parts/:id/approve` |
| `UNAUTHENTICATED` | 401 | No valid console session. / Wrong email or password, account locked or not active (same message for all). / Challenge expired; sign in again. | 217 routes |
| `UNKNOWN_ASSET` | 400, 403 | A value names an asset that is not yours and not public. / An asset was not uploaded by the renderer. | `POST /v1/partner/change-requests`<br>`POST /v1/render/jobs/:id/complete` |
| `UNKNOWN_FORM` | 400 | No published form with this slug. | `POST /v1/delivery/forms/:slug` |
| `UNKNOWN_ITEM` | 400 | A decision names an item not in this request. / No such set item. | `POST /v1/manage/change-requests/:id/amend`<br>`POST /v1/manage/change-requests/:id/approve` |
| `UNKNOWN_OPERATOR` | 400 | Not an active operator. | `POST /v1/manage/tickets/:ref/assign`<br>`POST /v1/manage/tickets/:ref/refer`<br>`POST /v1/manage/tickets/bulk`<br>`PUT /v1/manage/teams/:id/members` |
| `UNKNOWN_PERMISSION` | 400 | A permission key is not in the catalogue. | `POST /v1/manage/roles`<br>`PUT /v1/manage/operators/:id/permissions`<br>`PUT /v1/manage/roles/:key` |
| `UNKNOWN_ROLE` | 400 | No such role. | `PATCH /v1/manage/operators/:id`<br>`POST /v1/manage/operators` |
| `UNKNOWN_TEAM` | 400 | No such team. | `PATCH /v1/manage/tickets/:ref`<br>`POST /v1/manage/tickets/:ref/refer`<br>`POST /v1/manage/tickets/bulk` |
| `VALIDATION_FAILED` | 400 | The request does not match the schema; `issues` lists each field. / The result does not match the catalogue schema (`issues`). / `shape` and `diameter` must come together, and the shape must offer that diameter. | 172 routes |
| `VALUE_REQUIRED` | 400 | A set or insert item has no value. | `POST /v1/partner/change-requests` |
| `WEAK_PASSWORD` | 400 | Shorter than 12 or longer than 128 characters, contains your email name, or (in production) appears in known breaches; `detail` says which. / The temporary password fails the policy. / Password fails the policy. | `POST /v1/manage/auth/password`<br>`POST /v1/manage/operators`<br>`POST /v1/manage/operators/:id/reset-password`<br>`POST /v1/manage/partners/:id/users` |
| `WRONG_ENTRY` | 400 | The revision belongs to another entry. | `POST /v1/manage/entries/:type/publish`<br>`POST /v1/manage/entries/:type/rollback` |
| `WRONG_STATE` | 409 | Only drafts go to review. | `POST /v1/manage/blog/posts/:id/submit` |
