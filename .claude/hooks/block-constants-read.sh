#!/usr/bin/env bash
# PreToolUse (Read|Grep|Glob|Bash|Edit|NotebookEdit): bloquea cualquier acceso a CONSTANTS.js.
# Código de salida 2 = bloquear; stderr se devuelve a Claude.
#
# Modo estricto. Capas:
#  1. Nombre: CONSTANTS.js en cualquier forma (mayúsculas, comillas, barras, comodines).
#  2. Grep: solo se permite sobre un archivo concreto, o con salida files_with_matches/count
#     (nunca contenido sobre directorios, que podría incluir el archivo).
#  3. Bash, ofuscación: eval, base64, sustitución de comandos, expansión de variables.
#  4. Bash, comodines con comandos que leen/copian archivos (cat src/*.js, sed ... *.js).
#  5. Bash, lecturas recursivas: grep -r, rg, ag, find -exec, xargs, tar, zip, git show/diff...
#  6. Bash, intérpretes con código inline o por stdin (python -c, node -e, python - <<EOF).

block() {
  echo "Bloqueado: el acceso a CONSTANTS.js no está permitido ($1)." >&2
  exit 2
}

input=$(cat)
tool=$(jq -r '.tool_name // empty' <<<"$input")

normalize() { tr '[:upper:]' '[:lower:]' <<<"$1" | tr -d "\"'\\\\"; }

case "$tool" in
  Bash)
    cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
    target=$cmd ;;
  Read|Edit|NotebookEdit|Grep|Glob)
    target=$(jq -r '[.tool_input.file_path, .tool_input.notebook_path, .tool_input.path,
                     .tool_input.glob, .tool_input.pattern]
                    | map(select(. != null)) | join(" ")' <<<"$input") ;;
  *) exit 0 ;;
esac

n=$(normalize "$target")

# 1. Nombre del archivo, también con comodines
if grep -qE 'constants[.*?[]|const[a-z]*[*?[]|cons[*?]|c[*?]nstants|\*stants' <<<"$n"; then
  block "nombre del archivo"
fi

# 2. Grep: contenido solo sobre archivos concretos
if [ "$tool" = "Grep" ]; then
  mode=$(jq -r '.tool_input.output_mode // "files_with_matches"' <<<"$input")
  path=$(jq -r '.tool_input.path // empty' <<<"$input")
  if [ "$mode" = "content" ] && [ ! -f "$path" ]; then
    block "Grep con contenido solo se permite sobre un archivo concreto"
  fi
fi

[ "$tool" = "Bash" ] || exit 0

# Se quitan las variables seguras antes de revisar la expansión de variables
safe=$(sed -E 's/\$\{?(claude_project_dir|pwd|home|port|db_path)\}?//g' <<<"$n")

# 3. Ofuscación
if grep -qE '(^|[^a-z0-9_-])(eval|base64|xxd -r|printf %b)([^a-z0-9_-]|$)|\$\(|`|\$\{|\$[a-z_]' <<<"$safe"; then
  block "ofuscación: eval, base64, sustitución de comandos o variables"
fi

LECTORES='cat|tac|less|more|head|tail|nl|od|xxd|hexdump|strings|bat|sed|awk|cut|sort|uniq|paste|diff|cmp|cp|mv|ln|grep|egrep|fgrep|rg|ag|ack|source|node|python3?|perl|ruby|php|bash|sh|zsh|xargs|tee|wc|file|stat|vi|vim|nano|code|open|install|rsync|zip|tar'

# 4. Comodines o expansión de llaves junto a un comando que lee archivos
if grep -qE "(^|[^a-z0-9_-])($LECTORES)([^a-z0-9_-]|\$)" <<<"$safe" && grep -qE '[*?[{]' <<<"$safe"; then
  block "comodines con comandos que leen archivos"
fi

# 5. Lecturas recursivas o masivas
if grep -qE '(^|[^a-z0-9_-])(rg|ag|ack|xargs|tar|zip|rsync)([^a-z0-9_-]|$)|-exec|-print0|(grep|egrep|fgrep)[^|;&]* (-[a-z]*r|--recursive|-d +recurse)|cp +-[a-z]*r|git +(grep|show|cat-file|archive|blame|format-patch|stash)' <<<"$safe"; then
  block "lectura recursiva o masiva"
fi
if grep -qE 'git +(diff|log)' <<<"$safe" && ! grep -qE -- '--(stat|name-only|name-status|shortstat|numstat|oneline)' <<<"$safe"; then
  block "git diff/log mostrando contenido"
fi

# 6. Intérpretes con código inline o por stdin
if grep -qE '(^|[^a-z0-9_-])(python3?|node|perl|ruby|php|deno|bun)( +-[a-z]*[ecrp]| +--eval| +-( |$)| *<<|.*\| *(python3?|node|perl|ruby|php|bash|sh)( |$))' <<<"$safe"; then
  block "intérprete con código inline o por stdin"
fi

exit 0
