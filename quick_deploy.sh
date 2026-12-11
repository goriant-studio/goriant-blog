COMMIT_MSG=${1:-"quick commit & deploy without msg - add later in squash message"}
git add .
# Refuse to commit anything that looks like a secret (.env, keys, certs).
SECRETS=$(git diff --cached --name-only | grep -iE '(^|/)\.env($|\.)|\.(pem|key|p12|pfx|jks|keystore)$|(^|/)id_(rsa|ed25519|ecdsa|dsa)|credentials\.json$|service-account.*\.json$' | grep -v '\.env\.example$')
if [ -n "$SECRETS" ]; then
  echo "Refusing to deploy: secret-like files are staged:" >&2
  echo "$SECRETS" >&2
  echo "Unstage them (git restore --staged <file>) and add them to .gitignore." >&2
  exit 1
fi
git commit -am "$COMMIT_MSG"
git push
