import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CIN_PATTERN, MOROCCAN_PHONE, PASSWORD_POLICY } from '@s7etna/validation';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class DuplicateCheckDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(1, 80) firstName: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(1, 80) lastName: string;
  @ApiProperty({ example: '1990-04-12' }) @IsDateString({ strict: true }) dateOfBirth: string;
  @ApiPropertyOptional() @IsOptional() @Transform(upper) @Matches(CIN_PATTERN, { message: 'Invalid national ID (CIN) format' }) cin?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s.-]/g, '') : value)) @Matches(MOROCCAN_PHONE, { message: 'Invalid Moroccan phone number' }) phone?: string;
}

export class EmergencyContactDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 120) name: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 60) relationship: string;
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s.-]/g, '') : value)) @Matches(MOROCCAN_PHONE) phone: string;
}

export class RegisterPatientDto extends DuplicateCheckDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) firstNameAr?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) lastNameAr?: string;
  @ApiProperty({ enum: ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'] }) @IsIn(['MALE', 'FEMALE', 'OTHER', 'UNKNOWN']) sex: 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(200) addressLine?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) city?: string;
  @ApiPropertyOptional({ enum: ['fr', 'ar', 'en'] }) @IsOptional() @IsIn(['fr', 'ar', 'en']) preferredLanguage?: 'fr' | 'ar' | 'en';
  @ApiPropertyOptional({ type: EmergencyContactDto }) @IsOptional() @ValidateNested() @Type(() => EmergencyContactDto) emergencyContact?: EmergencyContactDto;
  @ApiProperty({ description: 'Patient consent to cross-facility sharing' }) @IsBoolean() networkConsent: boolean;
  @ApiPropertyOptional({ description: 'Reception reviewed candidates and confirms none match' }) @IsOptional() @IsBoolean() confirmNoDuplicate?: boolean;
}

export class ActivateAccountDto {
  @ApiProperty() @IsString() @Length(10, 30) medicalId: string;
  @ApiProperty() @IsString() @Length(6, 12) activationCode: string;
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsString() @Matches(PASSWORD_POLICY.pattern, { message: PASSWORD_POLICY.description }) password: string;
}

export class SearchQuery {
  @ApiProperty() @IsString() @Length(2, 80) q: string;
}

export class EstablishCareDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 300) reason: string;
  @ApiProperty({ enum: ['NFC', 'QR', 'MEDICAL_ID'] }) @IsIn(['NFC', 'QR', 'MEDICAL_ID']) method: 'NFC' | 'QR' | 'MEDICAL_ID';
}

export class FlagDuplicateDto {
  @ApiProperty() @IsUUID() otherPatientId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 500) reason: string;
}

export class ResolveDuplicateDto {
  @ApiProperty({ enum: ['CONFIRMED_DIFFERENT', 'MERGED'] }) @IsIn(['CONFIRMED_DIFFERENT', 'MERGED']) decision: 'CONFIRMED_DIFFERENT' | 'MERGED';
  @ApiPropertyOptional() @IsOptional() @IsUUID() survivorId?: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 500) note: string;
}
