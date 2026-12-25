function Card({ className, children }) {
  return (
    <div className={`rounded-card bg-surface ${className}`}>
      {children}
    </div>
  )
}

export default Card
