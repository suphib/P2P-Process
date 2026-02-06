'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { setAccessToken } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';

export default function CallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();

  useEffect(() => {
    const token = searchParams.get('token');
    if (token) {
      setAccessToken(token);
      refreshUser().then(() => {
        router.replace('/dashboard');
      });
    } else {
      router.replace('/login');
    }
  }, [searchParams, router, refreshUser]);

  return (
    <div className="flex items-center justify-center min-h-[200px]">
      <p className="text-muted-foreground">Anmeldung wird verarbeitet...</p>
    </div>
  );
}
