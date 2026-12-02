import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ImportCsvDto, QuickAddDto } from './dto/import.dto';
import { ImportService } from './import.service';

@ApiTags('import')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('import')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('csv')
  importCsv(@CurrentUser() user: AuthUser, @Body() dto: ImportCsvDto) {
    return this.importService.importCsv(user.userId, dto);
  }

  @Post('quick-add')
  quickAdd(@CurrentUser() user: AuthUser, @Body() dto: QuickAddDto) {
    return this.importService.quickAdd(user.userId, dto);
  }
}
