import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { authApi } from '../api/auth'
import { useAuthStore } from '../contexts/authStore'
import styles from './LoginPage.module.css'

const schema = z.object({
  fullName: z.string().min(2, 'Full name required'),
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

type Fields = z.infer<typeof schema>

export function RegisterPage() {
  const navigate = useNavigate()
  const { setAccessToken, setUser } = useAuthStore()

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Fields>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: Fields) => {
    try {
      const res = await authApi.register({ email: data.email, password: data.password, fullName: data.fullName })
      setAccessToken(res.data.accessToken)
      const me = await authApi.me()
      setUser(me.data)
      toast.success('Welcome to OURS!')
      navigate('/')
    } catch {
      toast.error('Registration failed. Email may already be in use.')
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logo}>
          <span className={styles.logoMark}>O</span>
          <span className={styles.logoText}>OURS</span>
        </div>
        <h1 className={styles.heading}>Create account</h1>
        <p className={styles.sub}>Join the design story archive</p>

        <form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
          {[
            { name: 'fullName' as const, label: 'Full name', type: 'text', placeholder: 'Your name' },
            { name: 'email' as const, label: 'Email', type: 'email', placeholder: 'you@example.com' },
            { name: 'password' as const, label: 'Password', type: 'password', placeholder: '8+ characters' },
            { name: 'confirmPassword' as const, label: 'Confirm password', type: 'password', placeholder: 'Repeat password' },
          ].map(f => (
            <div key={f.name} className={styles.field}>
              <label className={styles.label}>{f.label}</label>
              <input
                {...register(f.name)}
                type={f.type}
                placeholder={f.placeholder}
                className={`${styles.input} ${errors[f.name] ? styles.error : ''}`}
              />
              {errors[f.name] && <span className={styles.errorMsg}>{errors[f.name]?.message}</span>}
            </div>
          ))}

          <button type="submit" className={styles.submit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 size={15} />}
            Create account
          </button>
        </form>

        <p className={styles.footer}>
          Have an account? <Link to="/login" className={styles.link}>Sign in</Link>
        </p>
      </div>
    </div>
  )
}
