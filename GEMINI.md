# KSL Workspace Rules

## Response Style & File References
- **No In-Chat File Dumps**: Never paste, dump, or duplicate full SQL queries, test scripts, migration files, or large code files inside the chatbox when they already exist as files in the workspace.
- **Point to the File**: Link directly to the file using markdown file links (e.g. `[027_swipe_to_reply_test.sql](file:///c:/KSL/supabase/tests/027_swipe_to_reply_test.sql)` or line ranges) and provide a concise summary of what it does instead of repeating the raw code.

## Post-Query Delivery: Execution & Testing Guides
- **Step-by-Step Execution Guide**: Whenever a new query, migration script, or database change is generated, always end the response with a clear step-by-step guide explaining exactly what to do (e.g. where and how to apply the script in the Supabase SQL Editor).
- **Verification & Test Checklist**: Always include a concrete checklist detailing what to test in the application on behalf of the changes that were just altered, covering specific user flows and expected results.
