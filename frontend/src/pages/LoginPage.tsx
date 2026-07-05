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
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Password required'),
})

type Fields = z.infer<typeof schema>

export function LoginPage() {
  const navigate = useNavigate()
  const { setAccessToken, setUser } = useAuthStore()

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Fields>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: Fields) => {
    try {
      const res = await authApi.login(data)
      setAccessToken(res.data.accessToken)
      const me = await authApi.me()
      setUser(me.data)
      navigate('/')
    } catch {
      toast.error('Invalid email or password')
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logo}>
          <span className={styles.logoMark}>O</span>
          <span className={styles.logoText}>OURS</span>
        </div>
        <h1 className={styles.heading}>Welcome back</h1>
        <p className={styles.sub}>Sign in to your account</p>

        <form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
          <div className={styles.field}>
            <label className={styles.label}>Email</label>
            <input
              {...register('email')}
              type="email"
              className={`${styles.input} ${errors.email ? styles.error : ''}`}
              placeholder="you@example.com"
            />
            {errors.email && <span className={styles.errorMsg}>{errors.email.message}</span>}
          </div>

          <div className={styles.field}>
            <label className={styles.label}>Password</label>
            <input
              {...register('password')}
              type="password"
              className={`${styles.input} ${errors.password ? styles.error : ''}`}
              placeholder="••••••••"
            />
            {errors.password && <span className={styles.errorMsg}>{errors.password.message}</span>}
          </div>

          <button type="submit" className={styles.submit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 size={15} className="spin" />}
            Sign in
          </button>
        </form>

        <p className={styles.footer}>
          No account? <Link to="/register" className={styles.link}>Sign up</Link>
        </p>
      </div>
    </div>
  )
}
