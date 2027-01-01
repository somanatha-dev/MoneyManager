import { useApp } from '../../app/context.js'
import { choose, useSeveral } from '../../app/several.js'
import { Icon } from '../../components/icons.jsx'
import { controlName } from '../../domain/control.js'
import { switchTitle } from '../../domain/several.js'
import { Circle } from '../accounts/Circle.jsx'

/** Above every part of the super admin page. The circle leads to the other accounts. */
export function ControlHead({ title, children }) {
  const { accounts, navigate } = useApp()
  const { length } = useSeveral()
  const label = length > 1 ? switchTitle : 'Your account'
  return (
    <header className="hero control-head wide">
      <div>
        <p className="control-name">
          <Icon name="shield" size={17} />
          {controlName}
        </p>
        <button
          type="button"
          className="control-me"
          aria-label={label}
          title={label}
          onClick={() => (length > 1 ? choose() : navigate('You'))}
        >
          <Circle item={accounts.me} />
        </button>
      </div>
      <h1 className="title">{title}</h1>
      <p className="sub" role="status">
        {children}
      </p>
    </header>
  )
}
