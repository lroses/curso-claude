---
name: implement-plan
description: Implementa una issue de GitHub que ya tiene plan. Recibe el número de la issue, lee el plan con gh, escribe el código en git worktrees (uno principal de integración y uno propio por cada agente), lo verifica y deja la PR preparada para revisión. Si la issue no tiene plan, no la implementa. Avisa por Slack al canal curso-claude.
---

# implement-plan

Implementa la issue de GitHub cuyo número indica el usuario (`$ARGUMENTS`, p. ej. `12` o `#12`).

## Modelo de trabajo con git worktrees

**Todo el código se escribe en git worktrees, nunca en el checkout original** (el directorio donde se invocó la skill queda intacto, con los cambios sin commitear que tenga el usuario).

- **Worktree principal (siempre existe, uno por issue):** rama `<tipo>/<n>-<slug>` (p. ej. `feat/12-filtro-platos`). Es donde se **integra** todo el trabajo de los agentes, se resuelven los conflictos, se verifica que todo funciona y **desde donde se genera la PR**.
- **Worktree por agente (solo si varios agentes trabajan en la misma issue):** cada agente tiene su propio worktree y su propia rama `<tipo>/<n>-<slug>--<agente>`, creada a partir de la rama principal. Dos agentes nunca comparten worktree ni rama.
- Si la issue la hace un único agente (tú mismo), trabaja directamente en el worktree principal; no hace falta crear worktrees adicionales.

Ubicación: dentro de `.claude/worktrees/` en la raíz del repositorio (esa carpeta está en `.gitignore`; si no lo estuviera, añade `.claude/worktrees/` antes de crear nada). Ejecuta los comandos `git worktree add` desde la raíz del checkout original, para que las rutas relativas resuelvan bien:

```
<raíz-del-repo>/                                     ← checkout original (no se toca)
<raíz-del-repo>/.claude/worktrees/<n>-<slug>/             ← worktree principal
<raíz-del-repo>/.claude/worktrees/<n>-<slug>--<agente>/   ← worktree de cada agente
```

## Pasos

1. Si no se da número de issue, pídeselo al usuario y para.
2. Lee la issue y sus comentarios con `gh`:
   ```bash
   gh issue view <n> --json number,title,body,labels,state,comments
   ```
3. **Busca el plan**: un comentario cuyo cuerpo empiece por `## Plan de implementación` (el que publica `plan-feature`). Si hay varios, usa el más reciente.
   - **Si no hay plan: NO implementes nada.** Dile al usuario que la issue aún no está planificada y que primero debe ejecutar `/plan-feature <n>`. Para ahí (sin crear ramas, worktrees ni tocar código).
4. Lee `CLAUDE.md` y el código relacionado. Un worktree nuevo parte de un commit, así que **no incluye los cambios sin commitear del checkout original**: si `git status` muestra cambios que el plan necesita, avisa al usuario antes de seguir.
5. **Crea el worktree principal** desde `main` actualizada y prepara el entorno:
   ```bash
   git fetch origin main
   git worktree add -b <tipo>/<n>-<slug> .claude/worktrees/<n>-<slug> origin/main
   cd <raíz-del-repo>/.claude/worktrees/<n>-<slug> && npm install
   ```
   Cada worktree tiene su propio `node_modules` y, si se arranca la API, su propio `packages/api/resttek.db`. Si lanzas varios dev servers a la vez, usa puertos distintos (los tests de la API usan `:memory:` y no chocan).
6. **Reparte el trabajo.** Decide con el plan si hace falta más de un agente:
   - Solo si el plan se puede dividir en partes que **no toquen los mismos ficheros** (p. ej. API / frontend, o features distintas). Si no se puede dividir limpiamente, hazlo con un solo agente.
   - Por cada agente, crea su worktree a partir de la **rama principal** (no de `main`):
     ```bash
     git worktree add -b <tipo>/<n>-<slug>--<agente> .claude/worktrees/<n>-<slug>--<agente> <tipo>/<n>-<slug>
     cd <raíz-del-repo>/.claude/worktrees/<n>-<slug>--<agente> && npm install
     ```
   - Lanza cada agente con la herramienta Agent indicándole en el prompt: la ruta absoluta de **su** worktree (debe trabajar y commitear solo ahí), los pasos del plan que le tocan, los ficheros que puede modificar y que **no** debe tocar el worktree principal ni el de otros agentes, ni hacer push ni crear la PR. Pasa también las reglas de `CLAUDE.md` que le apliquen.
   - No uses `isolation: "worktree"` de la herramienta Agent para esto: crea los worktrees tú con la nomenclatura de arriba para controlar rama, ruta y base.
7. **Implementación.** Cada agente implementa sus pasos del plan en orden, en su worktree, respetando la arquitectura de `CLAUDE.md` (alias con extensión `.js`, errores `AppError` en `errors/DomainErrors.ts`, patrón Store en frontends, etc.), y escribe/actualiza tests junto al código cuando el plan lo indique. Cada agente verifica su parte (tests/build que le afecten) y deja **todo commiteado** en su rama con la skill `commit` (Conventional Commits, referenciando la issue). Un agente con cambios sin commitear no se puede integrar.
8. **Integración en el worktree principal** (solo tú, el agente principal, en `.claude/worktrees/<n>-<slug>`):
   ```bash
   git merge --no-ff <tipo>/<n>-<slug>--<agente>   # uno a uno, en el orden del plan
   ```
   - Resuelve los conflictos aquí, nunca en los worktrees de los agentes. Tras cada merge, comprueba que sigue compilando/pasando tests antes de integrar el siguiente.
   - Si hay un único agente (tú), este paso no aplica: ya trabajaste en el principal.
9. **Verifica el conjunto en el worktree principal** con la sección "Cómo verificar" del plan: `npm test`, `npm run test:admin`, `ng build` del frontend tocado y/o `curl` contra la API. Lo que pasaba por separado en cada worktree puede romperse al juntarlo: la verificación válida es esta. Si algo falla, corrígelo en el principal; si no se puede probar, anótalo.
10. Si algo del plan no es viable, para y explícalo al usuario en lugar de improvisar un cambio grande.
11. **Sube la rama principal** (las ramas de los agentes no se suben) y genera la PR desde ella:
    ```bash
    cd <raíz-del-repo>/.claude/worktrees/<n>-<slug>
    git push -u origin HEAD
    gh pr create --base main --title "<título conventional>" --body-file <fichero-temporal>
    ```
    El cuerpo debe incluir: resumen de cambios, `Closes #<n>`, cómo se verificó (resultados reales, indicando lo que falló o no se probó) y notas para el revisor. Termina el cuerpo con la línea de atribución indicada por el sistema. No hagas merge ni la marques como aprobada; no es draft salvo que haya verificaciones pendientes (en ese caso usa `--draft` y explícalo).
12. **Limpieza.** Una vez creada la PR, elimina los worktrees y las ramas locales de los agentes (la rama principal se conserva hasta que se haga merge de la PR):
    ```bash
    git worktree remove .claude/worktrees/<n>-<slug>--<agente>
    git branch -d <tipo>/<n>-<slug>--<agente>
    ```
    Deja el worktree principal por si hay que atender comentarios de la revisión, e indícale al usuario su ruta.
13. Muestra al usuario la URL de la PR, el resumen y la ruta del worktree principal.

## Aviso final por Slack (obligatorio)

Cuando la PR esté creada, envía un mensaje al canal **curso-claude** (ID `C0CN0UV4VBQ`) con `mcp__slack__slack_post_message`. Si su esquema no está cargado, cárgalo antes con ToolSearch (`select:mcp__slack__slack_post_message`).

```
✅ PR lista para revisar: #<n> <título de la issue>
PR: <url de la PR>
Cambios: <archivos o capas modificados>
Verificación: <qué se probó y resultado; di claramente si algo falló o no se probó>
```

No envíes aviso si te detuviste por falta de plan. Si el envío falla, díselo al usuario; no reintentes en bucle ni uses otro canal.
