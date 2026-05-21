import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateKnowledgeBaseArticleDto } from './dto/create-knowledge-base-article.dto';
import { UpdateKnowledgeBaseArticleDto } from './dto/update-knowledge-base-article.dto';
import { KnowledgeBaseService } from './knowledge-base.service';

@Controller('admin/support/knowledge-base')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
export class KnowledgeBaseController {
  constructor(private readonly knowledgeBaseService: KnowledgeBaseService) {}

  @Get()
  @SuperAdminPermissions('support.view')
  listArticles(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('featured') featured?: string,
  ) {
    return this.knowledgeBaseService.listAdminArticles({
      search,
      category,
      status,
      featured,
    });
  }

  @Get(':id')
  @SuperAdminPermissions('support.view')
  getArticle(@Param('id') id: string) {
    return this.knowledgeBaseService.getAdminArticleById(id);
  }

  @Post()
  @SuperAdminPermissions('support.manage')
  createArticle(
    @Body() dto: CreateKnowledgeBaseArticleDto,
    @Req() req: any,
  ) {
    return this.knowledgeBaseService.createArticle(dto, req.user);
  }

  @Patch(':id')
  @SuperAdminPermissions('support.manage')
  updateArticle(
    @Param('id') id: string,
    @Body() dto: UpdateKnowledgeBaseArticleDto,
    @Req() req: any,
  ) {
    return this.knowledgeBaseService.updateArticle(id, dto, req.user);
  }
}
