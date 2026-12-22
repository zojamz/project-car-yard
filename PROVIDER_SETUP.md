# Project Car Yard provider setup

The app keeps provider secrets on the server. Do not add them to browser JavaScript or commit real values.

## Supabase

- Set `PROJECT_CAR_YARD_SUPABASE_URL` and `PROJECT_CAR_YARD_SUPABASE_PUBLISHABLE_KEY` on Vercel and Render. The app uses these names to avoid conflicts with the Supabase Marketplace integration's variables.
- Apply the SQL migrations in `supabase/migrations/` before using the API.
- Enable anonymous sign-ins in Supabase Auth for database-backed shortlists. Without that setting, the shortlist falls back to this browser's local storage.
- Anonymous shortlists are tied to one browser's refresh token. They do not sync across devices and should be protected with CAPTCHA or another abuse control before public commercial use.
- Create the admin identity in Supabase Auth, confirm its email, then add its Auth user ID to `public.admin_users`. The request APIs check this table on every admin operation.

After the account exists and its email is confirmed, run this in the Supabase SQL Editor to grant the supplied Project Car Yard admin email access:

```sql
insert into public.admin_users (user_id)
select id
from auth.users
where lower(email) = lower('omarlattifs@gmail.com')
  and email_confirmed_at is not null
on conflict (user_id) do nothing;
```

If the query inserts no row, create and confirm the Auth account first, then run it again.

## VIN and supplier fitment

Without `FITMENT_API_URL`, the API calls the public NHTSA vPIC VIN decoder and returns vehicle identity only. This does not confirm parts, price, availability, or fitment.

For a supplier catalog, set both `FITMENT_API_URL` and `FITMENT_API_KEY`. The endpoint must accept `POST` JSON `{ "vin": "..." }` and return JSON shaped like:

```json
{
  "vehicle": "Vehicle description",
  "matchSummary": "Catalog response summary",
  "fitmentConfirmed": false,
  "parts": [{ "name": "Part description", "partNumber": "Supplier part number" }]
}
```

The storefront labels a result as confirmed only when the provider returns `fitmentConfirmed: true` and at least one part.

## File uploads

Logbook files are uploaded to the private Supabase `logbook-uploads` bucket. The bucket limits files to 10 MB and PDF, JPEG, PNG, or WebP. Admin users receive five-minute signed URLs when opening attachments.

## Email, SMS, and WhatsApp

- Email uses Resend: `RESEND_API_KEY`, `NOTIFICATIONS_FROM_EMAIL`, and `NOTIFICATIONS_TO_EMAIL`.
- SMS uses Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`, and `NOTIFICATIONS_TO_PHONE`.
- WhatsApp uses Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, and `NOTIFICATIONS_TO_PHONE`.
- Notifications are best-effort and do not block saving a customer request. Resend requires a valid sender; Twilio requires an enabled sender and destination.

Set provider secrets separately in both hosting dashboards. Keep non-secret setup values in the corresponding environment settings. A missing provider configuration leaves that channel inactive.
