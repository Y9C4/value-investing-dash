#!/bin/sh
# Run a command against the test database, e.g. .claude/testdb.sh pnpm dev
set -e
nc -z 127.0.0.1 54322 2>/dev/null || ssh -o ConnectTimeout=20 -fN dbtunnel
KEY=$(ssh -n -o ConnectTimeout=20 dbhost 'cd ~/Projects/value-investing-dash && PATH="$PATH:/usr/local/bin:$HOME/.orbstack/bin" ~/bin/supabase status -o env 2>/dev/null' | grep '^ANON_KEY=' | cut -d'"' -f2)
[ -n "$KEY" ] || { echo "testdb: no test key from dbhost" >&2; exit 1; }
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$KEY"
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
exec "$@"
