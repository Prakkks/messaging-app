import type { Request, Response, NextFunction } from 'express';
import { HttpStatus } from '../../utils/HttpStatus.js';
import { apiResponse } from '../../utils/ApiResponse.js';
import * as CustomerService from './customer.service.js';
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
  UpdateCustomerStatusInput,
  ResetCustomerPasswordInput,
  AdjustCustomerPointsInput,
  BulkAdjustCustomerPointsInput,
  ListCustomersQuery,
} from './customer.schemas.js';

export async function createCustomerHandler(
  req: Request<unknown, unknown, CreateCustomerInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { customer, conversationId } = await CustomerService.createCustomer(req.body);
    const json = customer.toJSON();

    res.status(HttpStatus.CREATED).json(
      apiResponse(HttpStatus.CREATED, 'Customer created successfully', {
        ...json,
        conversationId,
      }),
    );
  } catch (err) {
    next(err);
  }
}

export async function listCustomersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as ListCustomersQuery;
    const result = await CustomerService.listCustomers(query);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customers retrieved successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

export async function getCustomerHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const customer = await CustomerService.getCustomerById(req.params.id);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customer retrieved successfully', customer),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateCustomerHandler(
  req: Request<{ id: string }, unknown, UpdateCustomerInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await CustomerService.updateCustomer(req.params.id, req.body);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customer updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function updateCustomerStatusHandler(
  req: Request<{ id: string }, unknown, UpdateCustomerStatusInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await CustomerService.updateCustomerStatus(
      req.params.id,
      req.body.accountStatus,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customer status updated successfully', updated),
    );
  } catch (err) {
    next(err);
  }
}

export async function resetCustomerPasswordHandler(
  req: Request<{ id: string }, unknown, ResetCustomerPasswordInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await CustomerService.resetCustomerPassword(
      req.params.id,
      req.body.newPassword,
      req.user!.role,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customer password reset successfully', null),
    );
  } catch (err) {
    next(err);
  }
}

export async function deleteCustomerHandler(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await CustomerService.deleteCustomer(req.params.id, req.user!.role);
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customer deleted successfully', null),
    );
  } catch (err) {
    next(err);
  }
}

export async function adjustCustomerPointsHandler(
  req: Request<{ id: string }, unknown, AdjustCustomerPointsInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await CustomerService.adjustCustomerPoints(
      req.params.id,
      req.body,
      req.user!.sub,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Customer points adjusted successfully', result),
    );
  } catch (err) {
    next(err);
  }
}

export async function bulkAdjustCustomerPointsHandler(
  req: Request<unknown, unknown, BulkAdjustCustomerPointsInput>,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await CustomerService.bulkAdjustCustomerPoints(
      req.body,
      req.user!.sub,
    );
    res.status(HttpStatus.OK).json(
      apiResponse(HttpStatus.OK, 'Bulk customer points processed', result),
    );
  } catch (err) {
    next(err);
  }
}

