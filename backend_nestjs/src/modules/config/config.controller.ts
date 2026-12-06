/**
 * @file config.controller.ts
 * @description 系统参数控制器
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { RequireMenu } from '../../common/decorators/require-menu.decorator';
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { SystemConfigService } from './config.service';
import { CreateConfigDto } from './dto/create-config.dto';
import { ConfigListQueryDto } from './dto/config-list-query.dto';
import { UpdateConfigDto } from './dto/update-config.dto';

/**
 * 系统参数控制器
 */
@ApiTags('系统参数')
@Controller('api/system/configs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class ConfigController {
  constructor(private readonly configService: SystemConfigService) {}

  @RequireMenu('configManage')
  @Get()
  @ApiOperation({ summary: '获取配置列表' })
  getConfigList(@Query() query: ConfigListQueryDto) {
    return this.configService.getConfigList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取配置详情' })
  getConfigDetail(@Param('id') id: string) {
    return this.configService.getConfigDetail(Number(id));
  }

  @RequirePermission('system:config:add')
  @Post()
  @OperationLog('系统参数')
  @ApiOperation({ summary: '创建配置' })
  createConfig(@Body() createConfigDto: CreateConfigDto) {
    return this.configService.createConfig(createConfigDto);
  }

  @RequirePermission('system:config:edit')
  @Put(':id')
  @OperationLog('系统参数')
  @ApiOperation({ summary: '编辑配置' })
  updateConfig(
    @Param('id') id: string,
    @Body() updateConfigDto: UpdateConfigDto,
  ) {
    return this.configService.updateConfig(Number(id), updateConfigDto);
  }

  @RequirePermission('system:config:delete')
  @Delete(':id')
  @OperationLog('系统参数')
  @ApiOperation({ summary: '删除配置' })
  deleteConfig(@Param('id') id: string) {
    return this.configService.deleteConfig(Number(id));
  }
}
