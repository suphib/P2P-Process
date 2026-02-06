'use client';

import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/utils';
import { User, Mail, Shield, Calendar, Settings } from 'lucide-react';

const roleLabels: Record<string, string> = {
  ADMIN: 'Administrator',
  APPROVER: 'Genehmiger',
  CLERK: 'Sachbearbeiter',
  VIEWER: 'Betrachter',
};

export default function SettingsPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Card>
          <CardContent className="pt-6 space-y-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) return null;

  const initials = `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-semibold">Einstellungen</h2>
        <p className="text-sm text-muted-foreground">
          Verwalten Sie Ihr Profil und Ihre Einstellungen
        </p>
      </div>

      {/* User Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-5 w-5" />
            Profil
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="text-lg">{initials}</AvatarFallback>
            </Avatar>
            <div>
              <h3 className="text-lg font-semibold">
                {user.firstName} {user.lastName}
              </h3>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-3">
              <Mail className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-sm text-muted-foreground">E-Mail</p>
                <p className="font-medium">{user.email}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Shield className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-sm text-muted-foreground">Rolle</p>
                <Badge variant="secondary">
                  {roleLabels[user.role] || user.role}
                </Badge>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-sm text-muted-foreground">Erstellt am</p>
                <p className="font-medium">{formatDate(user.createdAt)}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div
                className={`h-5 w-5 mt-0.5 rounded-full border-2 ${
                  user.isActive
                    ? 'border-green-500 bg-green-500'
                    : 'border-red-500 bg-red-500'
                }`}
              />
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                <p className="font-medium">
                  {user.isActive ? 'Aktiv' : 'Inaktiv'}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Future Settings Placeholder */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Settings className="h-5 w-5" />
            Anwendungseinstellungen
          </CardTitle>
          <CardDescription>
            Weitere Einstellungen werden in zukünftigen Versionen verfügbar sein.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            <div className="text-center space-y-2">
              <Settings className="h-12 w-12 mx-auto opacity-20" />
              <p className="text-sm">
                Benachrichtigungen, Sprache, Erscheinungsbild und weitere
                Einstellungen sind in Planung.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
