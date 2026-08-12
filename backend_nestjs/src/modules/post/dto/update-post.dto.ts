/**
 * @file update-post.dto.ts
 * @description 编辑岗位 DTO
 */
import { PartialType } from '@nestjs/swagger';
import { CreatePostDto } from './create-post.dto';

/**
 * 编辑岗位参数
 */
export class UpdatePostDto extends PartialType(CreatePostDto) {}
