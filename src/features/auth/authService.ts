import { supabase } from '../../lib/supabase';

export type AppRole = 'buyer' | 'seller' | 'broker';

export function validateSignupInput(email: string, password: string, fullName: string): string[] {
  const errors: string[] = [];
  const normalizedEmail = email.trim();
  if (!normalizedEmail) errors.push('Email is required');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) errors.push('Enter a valid email address');
  if (password.length < 8) errors.push('Password must be at least 8 characters');
  if (fullName.trim().length < 2) errors.push('Full name must be at least 2 characters');
  return errors;
}


export async function signUp(
  email: string,
  password: string,
  fullName: string,
  role: AppRole = 'buyer',
) {
  const validationErrors = validateSignupInput(email, password, fullName);
  if (validationErrors.length) throw new Error(validationErrors.join('\n'));
  if (!['buyer', 'seller', 'broker'].includes(role)) throw new Error('Invalid account role');

  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name: fullName.trim(),
        role,
      },
    },
  });

  if (error) throw error;
  return data;
}


export async function signIn(email: string, password: string) {
  if (!email.trim() || !password) throw new Error('Email and password are required');
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) throw error;
  return data;
}


export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}


export async function getProfile() {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error('No authenticated user');

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userData.user.id)
    .single();

  if (error) throw error;
  return data;
}
