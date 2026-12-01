import type { Request, Response, NextFunction } from 'express'
import type { TableService } from '@services/table.service.js'
import type { Table } from '@models/table.model.js'
import type { AuthRequest } from '@shared/infrastructure/http/middlewares.js'

export class TableController {
    constructor(private readonly tableService: TableService) {}

    create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const table = await this.tableService.create(req.params.restaurantId as string, {
                number: req.body?.number,
                description: req.body?.description,
                capacity: req.body?.capacity
            })
            res.status(201).json(this.toJSON(table, this.roleOf(req)))
        } catch (error) {
            next(error)
        }
    }

    getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const tables = await this.tableService.findByRestaurantId(req.params.restaurantId as string)
            const role = this.roleOf(req)
            res.status(200).json(tables.map(t => this.toJSON(t, role)))
        } catch (error) {
            next(error)
        }
    }

    getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const table = await this.tableService.findById(req.params.restaurantId as string, req.params.id as string)
            res.status(200).json(this.toJSON(table, this.roleOf(req)))
        } catch (error) {
            next(error)
        }
    }

    update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const table = await this.tableService.update(req.params.restaurantId as string, req.params.id as string, {
                number: req.body?.number,
                description: req.body?.description,
                capacity: req.body?.capacity
            })
            res.status(200).json(this.toJSON(table, this.roleOf(req)))
        } catch (error) {
            next(error)
        }
    }

    changeStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const table = await this.tableService.changeStatus(req.params.restaurantId as string, req.params.id as string, {
                status: req.body?.status,
                reservationName: req.body?.reservationName,
                reservationPeople: req.body?.reservationPeople,
                reservationTime: req.body?.reservationTime
            })
            res.status(200).json(this.toJSON(table, this.roleOf(req)))
        } catch (error) {
            next(error)
        }
    }

    getReservation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const { table, reservation } = await this.tableService.getReservation(
                req.params.restaurantId as string,
                req.params.code as string
            )
            res.status(200).json({ table: this.toJSON(table, 'cliente'), reservation })
        } catch (error) {
            next(error)
        }
    }

    occupy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const table = await this.tableService.occupy(req.params.restaurantId as string, {
                tableId: req.body?.tableId,
                people: req.body?.people,
                reservationCode: req.body?.reservationCode
            })
            res.status(200).json(this.toJSON(table, this.roleOf(req)))
        } catch (error) {
            next(error)
        }
    }

    private roleOf(req: Request): string | undefined {
        return (req as AuthRequest).user?.role
    }

    /** Los clientes no reciben las claves reservation* (ni siquiera a null). */
    private toJSON(table: Table, role: string | undefined) {
        const base = {
            id: table.id,
            restaurantId: table.restaurantId,
            number: table.number,
            description: table.description,
            capacity: table.capacity,
            status: table.status,
            createdAt: table.createdAt,
            updatedAt: table.updatedAt
        }
        if (role === 'cliente') {
            return base
        }
        return {
            ...base,
            reservationCode: table.reservationCode,
            reservationName: table.reservationName,
            reservationPeople: table.reservationPeople,
            reservationTime: table.reservationTime
        }
    }
}
