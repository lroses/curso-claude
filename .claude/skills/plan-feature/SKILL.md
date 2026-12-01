---
name: plan-feature
description: Planifica una issue de GitHub sin implementarla. Recibe el número de la issue, la lee con gh, analiza el código y deja el plan como comentario en la propia issue. Avisa por Slack al canal curso-claude.
---

# plan-feature

Planifica la issue de GitHub cuyo número indica el usuario (`$ARGUMENTS`, p. ej. `12` o `#12`). **No modifiques código en esta skill**: solo investigas y publicas el plan como comentario en la issue.

## Pasos

1. Si no se da número de issue, pídeselo al usuario y para.
2. Lee la issue con `gh`:
   ```bash
   gh issue view <n> --json number,title,body,labels,state,comments
   ```
   Si no existe o está cerrada, díselo al usuario y para. Revisa también los comentarios por si ya hay un plan (empieza por `## Plan de implementación`): si lo hay, pregunta al usuario si quiere reemplazarlo antes de publicar otro.
3. Lee `CLAUDE.md`, `docs/arquitectura/`, `docs/dominio/` y el código relacionado. Respeta el estilo que aplique (hexagonal en `contexts/employee`, por capas en el resto; frontend con Store en admin/empleados).
4. Si hay ambigüedades que cambien el diseño, pregunta al usuario antes de seguir.
5. Escribe el plan en un fichero temporal (scratchpad) en Markdown, con la cabecera `## Plan de implementación` y estas secciones:
   - **Objetivo**: qué se quiere conseguir (ligado a los criterios de la issue).
   - **Cambios por capa/paquete**: ficheros concretos a crear o modificar (API: models/repositories/services/controllers/routes o contexts; frontend: pages/services/store/models).
   - **Casos de error y validación**: códigos HTTP y mensajes en español.
   - **Pasos de implementación**: lista numerada y ordenada.
   - **Cómo verificar**: tests a escribir/ejecutar (`npm test`, `npm run test:admin`, etc.) y, si aplica, peticiones `curl` con la respuesta esperada.
6. Publica el plan en la issue:
   ```bash
   gh issue comment <n> --body-file <fichero-temporal>
   ```
   No guardes el plan en `docs/plans/`: la fuente de verdad es el comentario de la issue.
7. Muestra al usuario un resumen del plan y la URL del comentario (la imprime `gh`).
8. Indícale que el siguiente paso es `/implement-plan <n>`.

## Aviso final por Slack (obligatorio)

Cuando el plan esté publicado, envía un mensaje al canal **curso-claude** (ID `C0CN0UV4VBQ`) con `mcp__slack__slack_post_message`. Si su esquema no está cargado, cárgalo antes con ToolSearch (`select:mcp__slack__slack_post_message`).

```
📝 Plan publicado: #<n> <título de la issue>
Issue: <url de la issue>
Resumen: <2-3 frases: qué se va a hacer y qué capas se tocan>
```

Si el envío falla, díselo al usuario; no reintentes en bucle ni uses otro canal.
