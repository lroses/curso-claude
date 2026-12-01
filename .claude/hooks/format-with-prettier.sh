#!/usr/bin/env bash
# PostToolUse (Edit|Write|Bash): formatea con prettier los archivos que acaba de modificar el agente.
#  - Edit|Write: el archivo indicado en tool_input.file_path.
#  - Bash: no hay file_path, así que se formatean los archivos de src/ modificados o nuevos según git.

input=$(cat)
tool=$(jq -r '.tool_name // empty' <<<"$input")

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

formatear() {
  local file=$1

  [ -n "$file" ] && [ -f "$file" ] || return 0

  case "$file" in
    *.js|*.json|*.md) ;;
    *) return 0 ;;
  esac

  # No formatear dependencias ni la carpeta de la base de datos
  case "$file" in
    */node_modules/*|node_modules/*|*/data/*|data/*|*/package-lock.json|package-lock.json) return 0 ;;
  esac

  if ! npx --no-install prettier --write "$file" >/dev/null 2>&1; then
    echo "Aviso: prettier no pudo formatear $file" >&2
  fi
}

case "$tool" in
  Bash)
    git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
    while IFS= read -r -d '' file; do
      formatear "$file"
    done < <(git ls-files -z --modified --others --exclude-standard -- src)
    ;;
  *)
    formatear "$(jq -r '.tool_input.file_path // empty' <<<"$input")"
    ;;
esac

exit 0
