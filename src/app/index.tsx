import { Redirect } from 'expo-router';
import { useAuth } from '../hooks/useAuth';

export default function Index() {
  const { user, role } = useAuth();

  if (!user) return <Redirect href="/login" />;
  if (role === 'aslab') return <Redirect href="/aslab/beranda" />;
  if (role === 'asprak') return <Redirect href="/asisten/beranda" />;
  if (role === 'praktikan') return <Redirect href="/praktikan/beranda" />;
  return <Redirect href="/akun-bermasalah" />;
}
