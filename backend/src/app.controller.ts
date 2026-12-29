import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { AppService } from './app.service.js';
import type { Response } from 'express';
import type { AuthenticatedRequest } from './auth.guard.js';
import { Public } from './auth.decorator.js';
import { MembershipService } from './membership.service.js';
import { BillingService } from './billing.service.js';
import { Roles } from './roles.decorator.js';
import { SchedulerService } from './scheduler.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly membershipService: MembershipService,
    private readonly billingService: BillingService,
    private readonly schedulerService: SchedulerService,
  ) {}

  @Get('health')
  @Public()
  health() {
    return { status: 'ok', service: 'gym-saas-backend' };
  }

  @Get('dashboard')
  dashboard(
    @Req() request: AuthenticatedRequest,
    @Query('range') range = 'year',
  ) {
    return this.appService.dashboard(request.user.tenantId, range);
  }

  @Get('students')
  students(
    @Req() request: AuthenticatedRequest,
    @Query() query: Record<string, string>,
  ) {
    return this.appService.students(request.user.tenantId, query);
  }

  @Post('students')
  createStudent(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createStudent(request.user.tenantId, body);
  }

  @Patch('students/:id')
  updateStudent(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateStudent(request.user.tenantId, id, body);
  }

  @Delete('students/:id')
  deleteStudent(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.appService.deleteStudent(request.user.tenantId, id);
  }

  @Post('students/:id/convert')
  convertLead(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.convertLead(request.user.tenantId, id, body);
  }

  @Get('packages')
  packages(@Req() request: AuthenticatedRequest) {
    return this.appService.packages(request.user.tenantId);
  }

  @Post('packages')
  createPackage(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createPackage(request.user.tenantId, body);
  }

  @Patch('packages/:id')
  updatePackage(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updatePackage(request.user.tenantId, id, body);
  }

  @Delete('packages/:id')
  archivePackage(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.appService.archivePackage(request.user.tenantId, id);
  }

  @Post('enrollments')
  enroll(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.enroll(request.user.tenantId, body);
  }

  @Get('memberships')
  memberships(@Req() request: AuthenticatedRequest) {
    return this.membershipService.list(request.user.tenantId);
  }

  @Post('memberships')
  @Roles('OWNER', 'STAFF')
  createMembership(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.membershipService.create(request.user.tenantId, body);
  }

  @Post('memberships/:id/renew')
  @Roles('OWNER', 'STAFF')
  renewMembership(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.membershipService.renew(request.user.tenantId, id, body);
  }

  @Post('memberships/:id/transitions')
  @Roles('OWNER', 'STAFF')
  scheduleTransition(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.membershipService.transition(request.user.tenantId, id, body);
  }

  @Post('membership-transitions/:id/cancel')
  @Roles('OWNER', 'STAFF')
  cancelTransition(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.membershipService.cancelTransition(request.user.tenantId, id);
  }

  @Get('membership-transitions')
  membershipTransitions(@Req() request: AuthenticatedRequest) {
    return this.membershipService.listTransitions(request.user.tenantId);
  }

  @Get('billing')
  billing(@Req() request: AuthenticatedRequest) {
    return this.appService.billing(request.user.tenantId);
  }

  @Post('payments')
  createPayment(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.billingService.recordPayment(request.user.tenantId, body);
  }

  @Get('billing/upcoming')
  upcomingPayments(@Req() request: AuthenticatedRequest) {
    return this.billingService.upcoming(request.user.tenantId);
  }

  @Get('billing/overdue')
  overduePayments(@Req() request: AuthenticatedRequest) {
    return this.billingService.overdue(request.user.tenantId);
  }

  @Post('billing/scheduled-run')
  @Roles('PLATFORM_ADMIN', 'OWNER')
  runScheduledBilling(@Req() request: AuthenticatedRequest) {
    if (request.user.role !== 'PLATFORM_ADMIN') return this.schedulerService.run();
    return this.schedulerService.run();
  }

  @Get('expenses')
  expenses(@Req() request: AuthenticatedRequest) {
    return this.appService.expenses(request.user.tenantId);
  }

  @Post('expenses')
  createExpense(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createExpense(request.user.tenantId, body);
  }

  @Patch('expenses/:id')
  updateExpense(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateExpense(request.user.tenantId, id, body);
  }

  @Delete('expenses/:id')
  deleteExpense(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.appService.deleteExpense(request.user.tenantId, id);
  }

  @Get('equipment')
  equipment(@Req() request: AuthenticatedRequest) {
    return this.appService.equipment(request.user.tenantId);
  }

  @Post('equipment')
  createEquipment(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createEquipment(request.user.tenantId, body);
  }

  @Patch('equipment/:id')
  updateEquipment(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateEquipment(request.user.tenantId, id, body);
  }

  @Delete('equipment/:id')
  deleteEquipment(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.appService.deleteEquipment(request.user.tenantId, id);
  }

  @Get('campaigns')
  campaigns(@Req() request: AuthenticatedRequest) {
    return this.appService.campaigns(request.user.tenantId);
  }

  @Post('campaigns')
  createCampaign(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.createCampaign(request.user.tenantId, body);
  }

  @Post('messages')
  sendMessage(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.sendMessage(request.user.tenantId, body);
  }

  @Get('reports/monthly')
  report(
    @Req() request: AuthenticatedRequest,
    @Query('month') month?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.appService.report(request.user.tenantId, month ?? '', startDate, endDate);
  }

  @Get('tenants/current')
  tenantSettings(@Req() request: AuthenticatedRequest) {
    return this.appService.tenantSettings(request.user.tenantId);
  }

  @Patch('tenants/current')
  updateTenant(
    @Req() request: AuthenticatedRequest,
    @Body() body: Record<string, unknown>,
  ) {
    return this.appService.updateTenant(request.user.tenantId, body);
  }

  @Get('reports/monthly.xlsx')
  async monthlyXlsx(
    @Req() request: AuthenticatedRequest,
    @Query('month') month: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Res() response: Response,
  ) {
    const buffer = await this.appService.monthlyXlsx(request.user.tenantId, month ?? '', startDate, endDate);
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', 'attachment; filename="monthly-billing-report.xlsx"');
    response.send(buffer);
  }
}
