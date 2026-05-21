import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { KnowledgeBaseService } from './knowledge-base.service';

@Controller('support/my-school/knowledge-base')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolKnowledgeBaseController {
  constructor(private readonly knowledgeBaseService: KnowledgeBaseService) {}

  @Get()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  listPublishedArticles(
    @Req() _req: any,
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('featured') featured?: string,
    @Query('limit') limit?: string,
  ) {
    return this.knowledgeBaseService.listPublishedArticles({
      search,
      category,
      featured,
      limit,
    });
  }

  @Get(':id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getPublishedArticle(@Param('id') id: string) {
    return this.knowledgeBaseService.getPublishedArticleById(id);
  }
}
