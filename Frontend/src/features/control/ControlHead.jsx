import { Icon } from '../../components/icons.jsx'
import { controlName } from '../../domain/control.js'

/** Above every page of the control centre. It always says where somebody is. */
export function ControlHead({ title, children }) {
  return (
    <header className="hero control-head wide">
      <p className="control-name">
        <Icon name="shield" size={17} />
        {controlName}
      </p>
      <h1 className="title">{title}</h1>
      <p className="sub" role="status">
        {children}
      </p>
    </header>
  )
}
