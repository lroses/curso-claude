---
description: Crea un commit siguiendo la especificación Conventional Commits
argument-hint: [contexto opcional sobre el cambio]
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*)
---

## Contexto

- Estado actual: !`git status --short`
- Cambios (staged y unstaged): !`git diff HEAD`
- Rama actual: !`git branch --show-current`
- Últimos commits (para seguir el estilo): !`git log --oneline -10`

## Tarea

Crea **un único commit** con los cambios actuales siguiendo la especificación [Conventional Commits 1.0.0](https://www.conventionalcommits.org/es/v1.0.0/).

Contexto adicional del usuario (si lo hay): $ARGUMENTS

### Formato

```
<tipo>[ámbito opcional][!]: <descripción>

[cuerpo opcional]

[pie(s) opcional(es)]
```

### Tipos permitidos

- `feat`: nueva funcionalidad (SemVer MINOR)
- `fix`: corrección de un bug (SemVer PATCH)
- `docs`: solo documentación
- `style`: formato, espacios, etc. sin cambio de lógica
- `refactor`: cambio de código que no corrige un bug ni añade funcionalidad
- `perf`: mejora de rendimiento
- `test`: añadir o corregir tests
- `build`: sistema de build o dependencias (npm, etc.)
- `ci`: configuración de integración continua
- `chore`: tareas de mantenimiento que no tocan `src` ni tests
- `revert`: revierte un commit anterior

### Reglas

1. **Descripción**: en español, en imperativo y minúscula inicial, sin punto final, máximo ~72 caracteres.
2. **Ámbito** (opcional): sustantivo entre paréntesis que indique la zona afectada, p. ej. `feat(vendehumos):`, `fix(db):`, `docs(api):`.
3. **Cuerpo** (opcional): línea en blanco tras la descripción; explica el *qué* y el *porqué*, no el *cómo*.
4. **Cambios incompatibles**: añade `!` tras el tipo/ámbito (`feat(api)!:`) y/o un pie `BREAKING CHANGE: <descripción>`.
5. **Pies**: formato `Token: valor` (p. ej. `Refs: #12`, `Closes: #5`).
6. Si los cambios mezclan varios propósitos independientes, avisa al usuario y propón dividirlos en varios commits en lugar de forzar uno solo.
7. Elige el tipo según la intención real del cambio, no según los archivos tocados.

### Pasos

1. Analiza el diff y decide tipo, ámbito y descripción.
2. Si no hay nada en staging, añade con `git add` solo los archivos relevantes (nunca archivos con secretos como `.env`; evita `git add -A` a ciegas).
3. Usa la tool `AskUserQuestion` para preguntarle al usuario si el mensaje le parece correcto. Si no, entonces redacta otro y le vuelves a preguntar. Cuando te de el ok, sigue con los siguientes pasos.
4. No hagas `git push` ni modifiques commits existentes (`--amend`) salvo que el usuario lo pida.
5. Al terminar, muestra el mensaje de commit creado.

### Ejemplos

```
feat(vendehumos): añadir paginación al listado
fix(db): corregir seed cuando la tabla ya tiene filas
docs(api): documentar parámetros de paginación
refactor(services): extraer validación a función reutilizable
feat(api)!: renombrar campo foto a fotoUrl

BREAKING CHANGE: el JSON ya no devuelve el campo `foto`
```
