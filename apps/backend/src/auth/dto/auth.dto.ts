import { IsEmail, IsString, MinLength, Matches, MaxLength } from 'class-validator';

export class RegisterDto {
  @IsEmail({}, { message: 'Ungültige E-Mail-Adresse' })
  email: string;

  @IsString()
  @MinLength(8, { message: 'Passwort muss mindestens 8 Zeichen lang sein' })
  @Matches(/[A-Z]/, { message: 'Passwort muss mindestens einen Großbuchstaben enthalten' })
  @Matches(/[a-z]/, { message: 'Passwort muss mindestens einen Kleinbuchstaben enthalten' })
  @Matches(/[0-9]/, { message: 'Passwort muss mindestens eine Zahl enthalten' })
  password: string;

  @IsString()
  @MinLength(1, { message: 'Vorname ist erforderlich' })
  @MaxLength(100)
  firstName: string;

  @IsString()
  @MinLength(1, { message: 'Nachname ist erforderlich' })
  @MaxLength(100)
  lastName: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'Ungültige E-Mail-Adresse' })
  email: string;

  @IsString()
  @MinLength(1, { message: 'Passwort ist erforderlich' })
  password: string;
}
