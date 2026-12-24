import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { AppService } from './app.service.js';
import type { Response } from 'express';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'gym-saas-backend' };
  }

  @Get('dashboard')
  dashboard(
    @Headers('x-tenant-id') tenantId: string,
    @Query('range') range = 'year',
  ) {
    return this.appService.dashboard(tenantId, range);
  }

  @Get('students')
  students(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: Record<string, string>,
  ) {
    return this.appService.students(tenantId, query);
  }

  @Post('students')
  createStudent(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createStudent(tenantId, body);
  }

  @Patch('students/:id')
  updateStudent(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateStudent(tenantId, id, body);
  }

  @Delete('students/:id')
  deleteStudent(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.appService.deleteStudent(tenantId, id);
  }

  @Post('students/:id/convert')
  convertLead(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.convertLead(tenantId, id, body);
  }

  @Get('packages')
  packages(@Headers('x-tenant-id') tenantId: string) {
    return this.appService.packages(tenantId);
  }

  @Post('packages')
  createPackage(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createPackage(tenantId, body);
  }

  @Patch('packages/:id')
  updatePackage(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updatePackage(tenantId, id, body);
  }

  @Delete('packages/:id')
  archivePackage(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.appService.archivePackage(tenantId, id);
  }

  @Post('enrollments')
  enroll(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.enroll(tenantId, body);
  }

  @Get('billing')
  billing(@Headers('x-tenant-id') tenantId: string) {
    return this.appService.billing(tenantId);
  }

  @Post('payments')
  createPayment(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createPayment(tenantId, body);
  }

  @Get('expenses')
  expenses(@Headers('x-tenant-id') tenantId: string) {
    return this.appService.expenses(tenantId);
  }

  @Post('expenses')
  createExpense(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createExpense(tenantId, body);
  }

  @Patch('expenses/:id')
  updateExpense(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateExpense(tenantId, id, body);
  }

  @Delete('expenses/:id')
  deleteExpense(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.appService.deleteExpense(tenantId, id);
  }

  @Get('equipment')
  equipment(@Headers('x-tenant-id') tenantId: string) {
    return this.appService.equipment(tenantId);
  }

  @Post('equipment')
  createEquipment(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createEquipment(tenantId, body);
  }

  @Patch('equipment/:id')
  updateEquipment(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateEquipment(tenantId, id, body);
  }

  @Delete('equipment/:id')
  deleteEquipment(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.appService.deleteEquipment(tenantId, id);
  }

  @Get('campaigns')
  campaigns(@Headers('x-tenant-id') tenantId: string) {
    return this.appService.campaigns(tenantId);
  }

  @Post('campaigns')
  createCampaign(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createCampaign(tenantId, body);
  }

  @Post('messages')
  sendMessage(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.sendMessage(tenantId, body);
  }

  @Get('reports/monthly')
  report(
    @Headers('x-tenant-id') tenantId: string,
    @Query('month') month?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.appService.report(tenantId, month ?? '', startDate, endDate);
  }

  @Get('tenants/current')
  tenantSettings(@Headers('x-tenant-id') tenantId: string) {
    return this.appService.tenantSettings(tenantId);
  }

  @Patch('tenants/current')
  updateTenant(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateTenant(tenantId, body);
  }

  @Get('reports/monthly.xlsx')
  async monthlyXlsx(
    @Headers('x-tenant-id') tenantId: string,
    @Query('month') month: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Res() response: Response,
  ) {
    const buffer = await this.appService.monthlyXlsx(tenantId, month ?? '', startDate, endDate);
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', 'attachment; filename="monthly-billing-report.xlsx"');
    response.send(buffer);
  }
}
