// A checkbox drawn as an iOS switch. Put it inside the <label> that names it.
function Switch(props) {
  return (
    <input
      type="checkbox"
      role="switch"
      className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-switch-off before:absolute before:top-0.5 before:left-0.5 before:h-6 before:w-6 before:rounded-full before:bg-white before:shadow-[0_1px_3px_rgba(0,0,0,0.3)] before:transition-transform before:content-[''] checked:bg-blue-500 checked:before:translate-x-5 disabled:opacity-40 motion-reduce:before:transition-none"
      {...props}
    />
  )
}

export default Switch
