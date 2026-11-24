```mermaid
graph TB
    subgraph "Monorepo resttek"
        subgraph "Frontends (Angular 21)"
            WA["web-admin<br/>:4200"]
            WC["web-clientes<br/>:4202"]
            WE["web-empleados<br/>:4201"]
            WS["web-shared<br/>(librería)"]
        end

        API["api<br/>Express + TS<br/>:3000"]

        DB[(SQLite)]
    end

    WA --> WS
    WC --> WS
    WE --> WS

    WA -- "proxy /api" --> API
    WC -- "proxy /api" --> API
    WE -- "proxy /api" --> API

    API --> DB
```