---
name: implement-plan
description: Implementa una issue de GitHub que ya tiene plan. Recibe el número de la issue, lee el plan con gh, escribe el código, lo verifica y deja la PR preparada para revisión. Si la issue no tiene plan, no la implementa. Avisa por Slack al canal curso-claude.
---

# implement-plan

Implementa la issue de GitHub cuyo número indica el usuario (`$ARGUMENTS`, p. ej. `12` o `#12`).

## Pasos

1. Si no se da número de issue, pídeselo al usuario y para.
2. Lee la issue y sus comentarios con `gh`:
   ```bash
   gh issue view <n> --json number,title,body,labels,state,comments
   ```
3. **Busca el plan**: un comentario cuyo cuerpo empiece por `## Plan de implementación` (el que publica `plan-feature`). Si hay varios, usa el más reciente.
   - **Si no hay plan: NO implementes nada.** Dile al usuario que la issue aún no está planificada y que primero debe ejecutar `/plan-feature <n>`. Para ahí (sin crear ramas ni tocar código).
4. Lee `CLAUDE.md` y el código relacionado. Comprueba que el árbol de trabajo está limpio o avisa al usuario de los cambios ajenos antes de crear la rama.
5. Crea una rama desde `main` actualizada: `git switch -c <tipo>/<n>-<slug>` (p. ej. `feat/12-filtro-platos`).
6. Implementa los pasos del plan en orden, respetando la arquitectura de `CLAUDE.md` (alias con extensión `.js`, errores `AppError` en `errors/DomainErrors.ts`, patrón Store en frontends, etc.). Escribe/actualiza tests junto al código cuando el plan lo indique.
7. Verifica con la sección "Cómo verificar" del plan: `npm test`, `npm run test:admin`, `ng build` del frontend tocado y/o `curl` contra la API. Si algo falla, corrígelo; si no se puede probar, anótalo.
8. Si algo del plan no es viable, para y explícalo al usuario en lugar de improvisar un cambio grande.
9. Commits con la skill `commit` (Conventional Commits), referenciando la issue. Sube la rama:
   ```bash
   git push -u origin HEAD
   ```
10. Deja la PR preparada para revisión:
    ```bash
    gh pr create --base main --title "<título conventional>" --body-file <fichero-temporal>
    ```
    El cuerpo debe incluir: resumen de cambios, `Closes #<n>`, cómo se verificó (resultados reales, indicando lo que falló o no se probó) y notas para el revisor. Termina el cuerpo con la línea de atribución indicada por el sistema. No hagas merge ni la marques como aprobada; no es draft salvo que haya verificaciones pendientes (en ese caso usa `--draft` y explícalo).
11. Muestra al usuario la URL de la PR y el resumen.

## Aviso final por Slack (obligatorio)

Cuando la PR esté creada, envía un mensaje al canal **curso-claude** (ID `C0CN0UV4VBQ`) con `mcp__slack__slack_post_message`. Si su esquema no está cargado, cárgalo antes con ToolSearch (`select:mcp__slack__slack_post_message`).

```
✅ PR lista para revisar: #<n> <título de la issue>
PR: <url de la PR>
Cambios: <archivos o capas modificados>
Verificación: <qué se probó y resultado; di claramente si algo falló o no se probó>
```

No envíes aviso si te detuviste por falta de plan. Si el envío falla, díselo al usuario; no reintentes en bucle ni uses otro canal.
