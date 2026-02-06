import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaService;
  let jwtService: JwtService;

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockJwtService = {
    signAsync: jest.fn(),
    verifyAsync: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string, defaultVal?: string) => defaultVal),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get<PrismaService>(PrismaService);
    jwtService = module.get<JwtService>(JwtService);

    jest.clearAllMocks();
  });

  describe('register', () => {
    const registerDto = {
      email: 'test@example.com',
      password: 'Test1234!',
      firstName: 'Test',
      lastName: 'User',
    };

    it('should register a new user', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'uuid-1',
        email: registerDto.email,
        firstName: registerDto.firstName,
        lastName: registerDto.lastName,
        role: 'CLERK',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.register(registerDto);

      expect(result.email).toBe(registerDto.email);
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: registerDto.email,
            firstName: registerDto.firstName,
            lastName: registerDto.lastName,
          }),
        }),
      );
    });

    it('should throw ConflictException if email exists', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing' });

      await expect(service.register(registerDto)).rejects.toThrow(ConflictException);
    });

    it('should hash the password with argon2', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockImplementation(async ({ data }) => {
        // Verify the password is hashed (argon2 hashes start with $argon2)
        expect(data.passwordHash).toMatch(/^\$argon2/);
        return { id: 'uuid-1', ...data, role: 'CLERK', isActive: true, createdAt: new Date(), updatedAt: new Date() };
      });

      await service.register(registerDto);
    });
  });

  describe('login', () => {
    const loginDto = { email: 'test@example.com', password: 'Test1234!' };

    it('should return tokens and user on valid credentials', async () => {
      const passwordHash = await argon2.hash(loginDto.password);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        email: loginDto.email,
        passwordHash,
        firstName: 'Test',
        lastName: 'User',
        role: 'CLERK',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.login(loginDto);

      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user.email).toBe(loginDto.email);
    });

    it('should throw UnauthorizedException for non-existent user', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for wrong password', async () => {
      const passwordHash = await argon2.hash('different-password');
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        email: loginDto.email,
        passwordHash,
        isActive: true,
      });

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for inactive user', async () => {
      const passwordHash = await argon2.hash(loginDto.password);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        email: loginDto.email,
        passwordHash,
        isActive: false,
      });

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for OAuth-only user (no password)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        email: loginDto.email,
        passwordHash: null,
        googleId: 'google-123',
        isActive: true,
      });

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should store hashed refresh token in database', async () => {
      const passwordHash = await argon2.hash(loginDto.password);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        email: loginDto.email,
        passwordHash,
        firstName: 'Test',
        lastName: 'User',
        role: 'CLERK',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      await service.login(loginDto);

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'uuid-1' },
          data: expect.objectContaining({
            refreshToken: expect.stringMatching(/^\$argon2/),
          }),
        }),
      );
    });
  });

  describe('refreshTokens', () => {
    it('should return new tokens and user for valid refresh token', async () => {
      const refreshToken = 'valid-refresh-token';
      const hashedRefresh = await argon2.hash(refreshToken);

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        role: 'CLERK',
        refreshToken: hashedRefresh,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('new-access-token')
        .mockResolvedValueOnce('new-refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.refreshTokens('uuid-1', refreshToken);

      expect(result.accessToken).toBe('new-access-token');
      expect(result.refreshToken).toBe('new-refresh-token');
      expect(result.user.email).toBe('test@example.com');
    });

    it('should throw UnauthorizedException for invalid refresh token', async () => {
      const hashedRefresh = await argon2.hash('correct-token');

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        refreshToken: hashedRefresh,
        isActive: true,
      });

      await expect(service.refreshTokens('uuid-1', 'wrong-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException if user has no refresh token', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'uuid-1',
        refreshToken: null,
        isActive: true,
      });

      await expect(service.refreshTokens('uuid-1', 'any-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('validateGoogleUser', () => {
    const googleProfile = {
      googleId: 'google-123',
      email: 'google@example.com',
      firstName: 'Google',
      lastName: 'User',
      avatarUrl: 'https://photo.url/pic.jpg',
    };

    it('should create a new user if not found by googleId or email', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce(null)  // findUnique by googleId
        .mockResolvedValueOnce(null); // findUnique by email
      const newUser = {
        id: 'uuid-new',
        ...googleProfile,
        role: 'CLERK',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.user.create.mockResolvedValue(newUser);
      mockJwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.validateGoogleUser(googleProfile);

      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: googleProfile.email,
            googleId: googleProfile.googleId,
            firstName: googleProfile.firstName,
            lastName: googleProfile.lastName,
          }),
        }),
      );
      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
    });

    it('should link Google account to existing user found by email', async () => {
      const existingUser = {
        id: 'uuid-existing',
        email: googleProfile.email,
        passwordHash: 'some-hash',
        googleId: null,
        role: 'CLERK',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.user.findUnique
        .mockResolvedValueOnce(null)         // findUnique by googleId
        .mockResolvedValueOnce(existingUser); // findUnique by email
      mockPrisma.user.update.mockResolvedValue({
        ...existingUser,
        googleId: googleProfile.googleId,
        avatarUrl: googleProfile.avatarUrl,
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');

      const result = await service.validateGoogleUser(googleProfile);

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: existingUser.id },
          data: expect.objectContaining({
            googleId: googleProfile.googleId,
            avatarUrl: googleProfile.avatarUrl,
          }),
        }),
      );
      expect(result.accessToken).toBe('access-token');
    });

    it('should return tokens for existing user found by googleId', async () => {
      const existingUser = {
        id: 'uuid-existing',
        email: googleProfile.email,
        googleId: googleProfile.googleId,
        role: 'CLERK',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        firstName: 'Google',
        lastName: 'User',
      };
      mockPrisma.user.findUnique.mockResolvedValueOnce(existingUser);
      mockJwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.validateGoogleUser(googleProfile);

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
      expect(result.accessToken).toBe('access-token');
      expect(result.user.email).toBe(googleProfile.email);
    });

    it('should throw UnauthorizedException for deactivated user', async () => {
      const inactiveUser = {
        id: 'uuid-inactive',
        email: googleProfile.email,
        googleId: googleProfile.googleId,
        role: 'CLERK',
        isActive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockPrisma.user.findUnique.mockResolvedValueOnce(inactiveUser);

      await expect(service.validateGoogleUser(googleProfile)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('should null out refresh token', async () => {
      mockPrisma.user.update.mockResolvedValue({});

      await service.logout('uuid-1');

      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: { refreshToken: null },
      });
    });
  });
});
