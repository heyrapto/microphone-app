import AVKit
import ExpoModulesCore
import UIKit

public final class RoutePickerView: ExpoView {
  private let picker = AVRoutePickerView()

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    picker.prioritizesVideoDevices = false
    picker.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    picker.frame = bounds
    addSubview(picker)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    picker.frame = bounds
  }

  func setTintColor(_ color: UIColor?) {
    picker.tintColor = color
  }

  func setActiveTintColor(_ color: UIColor?) {
    picker.activeTintColor = color
  }
}
