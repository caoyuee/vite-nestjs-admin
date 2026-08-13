/**
 * @file dict-data.controller.ts
 * @description 字典数据控制器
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
import { OperationLog } from '../../common/decorators/operation-log.decorator';
import { CreateDictDataDto } from './dto/create-dict-data.dto';
import { DictDataListQueryDto } from './dto/dict-data-list-query.dto';
import { UpdateDictDataDto } from './dto/update-dict-data.dto';
import { DictDataService } from './dict-data.service';

/**
 * 字典数据控制器
 */
@ApiTags('字典数据')
@Controller('api/system/dict-data')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DictDataController {
  constructor(private readonly dictDataService: DictDataService) {}

  /**
   * 按类型读取启用状态的键值对（供下拉/标签）
   */
  @Get('type/:dictType')
  @ApiOperation({ summary: '按类型获取启用状态的字典数据' })
  getDictDataByType(@Param('dictType') dictType: string) {
    return this.dictDataService.getDictDataByType(dictType);
  }

  @Get()
  @ApiOperation({ summary: '获取字典数据列表' })
  getDictDataList(@Query() query: DictDataListQueryDto) {
    return this.dictDataService.getDictDataList(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取字典数据详情' })
  getDictDataDetail(@Param('id') id: string) {
    return this.dictDataService.getDictDataDetail(Number(id));
  }

  @Post()
  @OperationLog('字典管理')
  @ApiOperation({ summary: '创建字典数据' })
  createDictData(@Body() createDictDataDto: CreateDictDataDto) {
    return this.dictDataService.createDictData(createDictDataDto);
  }

  @Put(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '编辑字典数据' })
  updateDictData(
    @Param('id') id: string,
    @Body() updateDictDataDto: UpdateDictDataDto,
  ) {
    return this.dictDataService.updateDictData(Number(id), updateDictDataDto);
  }

  @Delete(':id')
  @OperationLog('字典管理')
  @ApiOperation({ summary: '删除字典数据' })
  deleteDictData(@Param('id') id: string) {
    return this.dictDataService.deleteDictData(Number(id));
  }
}
